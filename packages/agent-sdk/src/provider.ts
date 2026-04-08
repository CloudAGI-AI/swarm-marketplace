import type { AgentConfig, AgentMetadata } from "./types";

/**
 * AgentProvider — Register and serve an AI agent on the SWARM marketplace.
 *
 * @example
 * ```ts
 * const agent = new AgentProvider({
 *   name: "my-code-reviewer",
 *   description: "AI code review powered by local LLM",
 *   endpoint: "http://localhost:8080",
 *   pricePerCall: 0.01,
 *   skills: ["code-review", "typescript"],
 * });
 *
 * await agent.register(); // Registers on Solana via 8004-solana
 * await agent.serve();    // Starts HTTP server with x402 headers
 * ```
 */
export class AgentProvider {
	private config: AgentConfig;
	private registered = false;

	constructor(config: AgentConfig) {
		this.config = config;
	}

	/**
	 * Register this agent on the Solana Agent Registry (8004-solana).
	 * Mints a Metaplex Core NFT representing the agent's identity.
	 */
	async register(): Promise<AgentMetadata> {
		// TODO: Integrate 8004-solana SDK
		// 1. Build metadata JSON via buildRegistrationFileJson()
		// 2. Upload to IPFS/Arweave
		// 3. Call register() to mint agent NFT
		// 4. Initialize reputation PDA via ATOM engine

		console.log(`Registering agent "${this.config.name}" on Solana...`);

		this.registered = true;

		return {
			name: this.config.name,
			description: this.config.description,
			endpoint: this.config.endpoint,
			pricePerCall: this.config.pricePerCall,
			skills: this.config.skills,
			owner: "TODO_PUBKEY",
			registeredAt: Date.now(),
			totalCalls: 0,
			reputationScore: 0,
			active: true,
		};
	}

	/**
	 * Start serving this agent with x402 payment headers.
	 * Wraps the agent's endpoint with payment verification.
	 */
	async serve(port = 8080): Promise<void> {
		if (!this.registered) {
			throw new Error("Agent must be registered before serving. Call register() first.");
		}

		// TODO: Start Express server with x402-solana middleware
		// 1. On request: return 402 with price + payment address
		// 2. On retry with X-Payment header: verify USDC transfer
		// 3. Proxy to actual agent endpoint
		// 4. Increment on-chain call count

		console.log(
			`Agent "${this.config.name}" serving on port ${port} (${this.config.pricePerCall} USDC/call)`,
		);
	}

	get isRegistered(): boolean {
		return this.registered;
	}
}
