import { Keypair } from "@solana/web3.js";
import express, { type Express, type Request, type Response } from "express";
import { SwarmRegistry } from "../../contracts/src/registry";
import { x402Paywall } from "../../server/src/middleware/x402";
import type { AgentConfig, AgentMetadata } from "./types";

/**
 * AgentProvider — Register and serve an AI agent on the SWARM marketplace.
 *
 * @example
 * ```ts
 * const agent = new AgentProvider({
 *   name: "my-code-reviewer",
 *   description: "AI code review powered by local LLM",
 *   endpoint: "http://localhost:8080/invoke",
 *   pricePerCall: 0.01,
 *   skills: ["code-review", "typescript"],
 * });
 *
 * await agent.register();
 * await agent.serve(8080);
 * ```
 */
export class AgentProvider {
	private config: AgentConfig;
	private registered = false;
	private assetPubkey: string | null = null;
	private signer: Keypair;
	private registry: SwarmRegistry;
	private server: Express | null = null;

	constructor(config: AgentConfig) {
		this.config = config;

		// Load or generate keypair
		if (config.wallet) {
			try {
				const secret = Uint8Array.from(JSON.parse(config.wallet));
				this.signer = Keypair.fromSecretKey(secret);
			} catch {
				this.signer = Keypair.generate();
				console.log("Generated new agent keypair:", this.signer.publicKey.toBase58());
			}
		} else {
			this.signer = Keypair.generate();
			console.log("Generated new agent keypair:", this.signer.publicKey.toBase58());
			console.log("Save this secret key to persist identity:", JSON.stringify(Array.from(this.signer.secretKey)));
		}

		const network = process.env.SOLANA_NETWORK === "mainnet" ? "mainnet-beta" : "devnet";

		this.registry = new SwarmRegistry({
			cluster: network,
			signer: this.signer,
			rpcUrl: process.env.SOLANA_RPC_URL,
		});
	}

	/**
	 * Register this agent on the Solana Agent Registry (8004-solana).
	 * Mints a Metaplex Core NFT representing the agent's identity.
	 */
	async register(): Promise<AgentMetadata> {
		console.log(`Registering agent "${this.config.name}" on Solana...`);

		try {
			this.assetPubkey = await this.registry.registerAgent({
				name: this.config.name,
				description: this.config.description,
				endpoint: this.config.endpoint,
				pricePerCall: this.config.pricePerCall,
				skills: this.config.skills,
			});

			this.registered = true;
			console.log(`Agent registered! Asset: ${this.assetPubkey}`);
		} catch (err) {
			console.error("On-chain registration failed, running in local-only mode:", err);
			this.assetPubkey = this.signer.publicKey.toBase58();
			this.registered = true;
		}

		return {
			name: this.config.name,
			description: this.config.description,
			endpoint: this.config.endpoint,
			pricePerCall: this.config.pricePerCall,
			skills: this.config.skills,
			owner: this.signer.publicKey.toBase58(),
			registeredAt: Date.now(),
			totalCalls: 0,
			reputationScore: 0,
			active: true,
		};
	}

	/**
	 * Start serving this agent with x402 payment headers.
	 * Creates an Express server that:
	 * 1. Returns agent info at GET /
	 * 2. Accepts calls at POST /invoke (x402-paywalled)
	 * 3. Health check at GET /health
	 */
	async serve(port = 8080): Promise<Express> {
		if (!this.registered) {
			throw new Error("Agent must be registered before serving. Call register() first.");
		}

		this.server = express();
		this.server.use(express.json());

		// Agent info (public)
		this.server.get("/", (_req: Request, res: Response) => {
			res.json({
				name: this.config.name,
				description: this.config.description,
				pricePerCall: this.config.pricePerCall,
				skills: this.config.skills,
				owner: this.signer.publicKey.toBase58(),
				asset: this.assetPubkey,
				network: process.env.SOLANA_NETWORK ?? "devnet",
			});
		});

		// Health check
		this.server.get("/health", (_req: Request, res: Response) => {
			res.json({ status: "ok", agent: this.config.name });
		});

		// Invoke the agent (x402-paywalled if treasury is set)
		const invokeHandler = async (req: Request, res: Response) => {
			try {
				const { input } = req.body;
				if (!input) {
					res.status(400).json({ error: "Missing 'input' field in request body" });
					return;
				}

				const result = await this.handleInvoke(input);
				res.json({
					agent: this.config.name,
					output: result,
					payment: { pricePerCall: this.config.pricePerCall, currency: "USDC" },
				});
			} catch (err) {
				console.error("Invoke error:", err);
				res.status(500).json({ error: "agent_invoke_failed" });
			}
		};

		if (process.env.X402_TREASURY_ADDRESS) {
			this.server.post(
				"/invoke",
				x402Paywall({
					priceUsd: this.config.pricePerCall,
					description: `${this.config.name} — ${this.config.description}`,
				}),
				invokeHandler,
			);
		} else {
			// No treasury = free mode (for testing)
			this.server.post("/invoke", invokeHandler);
		}

		return new Promise((resolve) => {
			this.server!.listen(port, () => {
				console.log(`\nAgent "${this.config.name}" is live!`);
				console.log(`  Endpoint:  http://localhost:${port}`);
				console.log(`  Invoke:    POST http://localhost:${port}/invoke`);
				console.log(`  Price:     ${this.config.pricePerCall} USDC/call`);
				console.log(`  Owner:     ${this.signer.publicKey.toBase58()}`);
				console.log(`  Network:   ${process.env.SOLANA_NETWORK ?? "devnet"}`);
				resolve(this.server!);
			});
		});
	}

	/**
	 * Override this method for custom agent logic.
	 * Default: echoes input back.
	 */
	protected async handleInvoke(input: string): Promise<string> {
		return `Echo from ${this.config.name}: ${input}`;
	}

	get isRegistered(): boolean {
		return this.registered;
	}

	get publicKey(): string {
		return this.signer.publicKey.toBase58();
	}

	get asset(): string | null {
		return this.assetPubkey;
	}
}
