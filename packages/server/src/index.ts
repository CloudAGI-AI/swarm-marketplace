import express, { type Express } from "express";
import { config } from "dotenv";

config({ path: "../../.env" });

const app: Express = express();
app.use(express.json());

const PORT = process.env.PORT || 3001;

app.get("/health", (_req, res) => {
	res.json({ status: "ok", service: "swarm-marketplace", version: "0.1.0" });
});

app.get("/v1/agents", (_req, res) => {
	// TODO: Fetch agents from 8004-solana registry
	res.json({ agents: [], total: 0 });
});

app.listen(PORT, () => {
	console.log(`SWARM Marketplace API running on http://localhost:${PORT}`);
});

export { app };
