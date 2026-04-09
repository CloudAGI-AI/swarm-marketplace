import express, { type Express, type Request, type Response } from "express";
import { config } from "dotenv";
import { SwarmRegistry } from "../../contracts/src/registry";
import { x402Paywall } from "./middleware/x402";

function getParam(req: Request, key: string): string {
	const val = req.params[key];
	return Array.isArray(val) ? val[0] : val;
}

config({ path: "../../.env" });

const app: Express = express();
app.use(express.json());

const PORT = process.env.PORT || 3001;

// Initialize registry (read-only, no signer needed for listing)
const registry = new SwarmRegistry({
	cluster: process.env.SOLANA_NETWORK === "mainnet" ? "mainnet-beta" : "devnet",
	rpcUrl: process.env.SOLANA_RPC_URL,
});

// Health check
app.get("/health", (_req: Request, res: Response) => {
	res.json({
		status: "ok",
		service: "swarm-marketplace",
		version: "0.1.0",
		network: process.env.SOLANA_NETWORK ?? "devnet",
	});
});

// List all registered agents
app.get("/v1/agents", async (_req: Request, res: Response) => {
	try {
		const agents = await registry.listAgents();
		res.json({ agents, total: agents.length });
	} catch (err) {
		console.error("Failed to list agents:", err);
		res.json({ agents: [], total: 0, error: "registry_unavailable" });
	}
});

// Get single agent details
app.get("/v1/agents/:pubkey", async (req: Request, res: Response) => {
	try {
		const agent = await registry.getAgent(getParam(req, "pubkey"));
		if (!agent) {
			res.status(404).json({ error: "agent_not_found" });
			return;
		}
		res.json(agent);
	} catch (err) {
		console.error("Failed to get agent:", err);
		res.status(500).json({ error: "internal_error" });
	}
});

// Call an agent (x402 paywalled)
app.post(
	"/v1/agents/:pubkey/call",
	x402Paywall({ priceUsd: 0.01, description: "SWARM agent call" }),
	async (req: Request, res: Response) => {
		try {
			const agent = await registry.getAgent(getParam(req, "pubkey"));
			if (!agent) {
				res.status(404).json({ error: "agent_not_found" });
				return;
			}

			// Proxy the request to the agent's endpoint
			const agentResponse = await fetch(agent.endpoint, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(req.body),
			});

			const data = await agentResponse.json();
			res.json({
				agent: agent.name,
				result: data,
				payment: { settled: true, amount: agent.pricePerCall, currency: "USDC" },
			});
		} catch (err) {
			console.error("Agent call failed:", err);
			res.status(502).json({ error: "agent_call_failed" });
		}
	},
);

// Submit feedback for an agent
app.post("/v1/agents/:pubkey/feedback", async (req: Request, res: Response) => {
	try {
		const { score, comment } = req.body;
		if (typeof score !== "number" || score < 0 || score > 100) {
			res.status(400).json({ error: "score must be 0-100" });
			return;
		}
		// Feedback requires a signer — for now return acknowledgment
		res.json({
			status: "pending",
			message: "Feedback submission requires wallet signature (coming in M1)",
		});
	} catch (err) {
		console.error("Feedback failed:", err);
		res.status(500).json({ error: "feedback_failed" });
	}
});

app.listen(PORT, () => {
	console.log(`SWARM Marketplace API running on http://localhost:${PORT}`);
	console.log(`Network: ${process.env.SOLANA_NETWORK ?? "devnet"}`);
});

export { app };
