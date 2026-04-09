/**
 * x402-solana Express middleware for SWARM agent payments.
 * Protects agent endpoints with USDC micropayments on Solana.
 */
import type { Request, Response, NextFunction } from "express";
import {
	X402PaymentHandler,
	type RouteConfig,
	type X402ServerConfig,
} from "x402-solana/server";
import { toAtomicUnits, getDefaultTokenAsset } from "x402-solana";

const FACILITATOR_URL = "https://facilitator.payai.network";

export interface X402MiddlewareConfig {
	network: "solana" | "solana-devnet";
	treasuryAddress: string;
	apiKeyId?: string;
	apiKeySecret?: string;
}

/**
 * Create x402 payment middleware for Express.
 *
 * Usage:
 * ```ts
 * app.post("/v1/agents/:id/call", x402Paywall({ priceUsd: 0.01 }), callAgentHandler);
 * ```
 */
export function createX402Handler(config: X402MiddlewareConfig) {
	const serverConfig: X402ServerConfig = {
		network: config.network,
		treasuryAddress: config.treasuryAddress,
		facilitatorUrl: FACILITATOR_URL,
		apiKeyId: config.apiKeyId,
		apiKeySecret: config.apiKeySecret,
		defaultDescription: "SWARM Agent Marketplace — pay-per-call",
		defaultTimeoutSeconds: 60,
	};

	const handler = new X402PaymentHandler(serverConfig);

	return handler;
}

/**
 * Express middleware that gates a route behind x402 payment.
 */
export function x402Paywall(opts: { priceUsd: number; description?: string }) {
	const network = (process.env.SOLANA_NETWORK === "mainnet" ? "solana" : "solana-devnet") as
		| "solana"
		| "solana-devnet";
	const treasuryAddress = process.env.X402_TREASURY_ADDRESS ?? "";

	if (!treasuryAddress) {
		console.warn("X402_TREASURY_ADDRESS not set — x402 paywall disabled");
		return (_req: Request, _res: Response, next: NextFunction) => next();
	}

	const handler = createX402Handler({ network, treasuryAddress });
	const token = getDefaultTokenAsset(network);

	const routeConfig: RouteConfig = {
		amount: toAtomicUnits(opts.priceUsd, token.decimals).toString(),
		asset: token,
		description: opts.description ?? `Agent call — ${opts.priceUsd} USDC`,
	};

	return async (req: Request, res: Response, next: NextFunction) => {
		try {
			const paymentHeader = handler.extractPayment(
				req.headers as Record<string, string | string[] | undefined>,
			);

			if (!paymentHeader) {
				const requirements = await handler.createPaymentRequirements(
					routeConfig,
					`${req.protocol}://${req.get("host")}${req.originalUrl}`,
				);
				const { body } = handler.create402Response(
					requirements,
					req.originalUrl,
				);
				res.status(402).json(body);
				return;
			}

			const requirements = await handler.createPaymentRequirements(
				routeConfig,
				`${req.protocol}://${req.get("host")}${req.originalUrl}`,
			);

			const verification = await handler.verifyPayment(paymentHeader, requirements);

			if (!verification.isValid) {
				res.status(402).json({
					error: "payment_invalid",
					reason: verification.invalidReason,
				});
				return;
			}

			const settlement = await handler.settlePayment(paymentHeader, requirements);

			if (!settlement.success) {
				res.status(402).json({
					error: "settlement_failed",
					reason: settlement.errorReason,
				});
				return;
			}

			// Payment verified and settled — proceed to agent handler
			(req as Request & { x402: { settled: boolean } }).x402 = { settled: true };
			next();
		} catch (err) {
			console.error("x402 middleware error:", err);
			res.status(500).json({ error: "payment_processing_error" });
		}
	};
}
