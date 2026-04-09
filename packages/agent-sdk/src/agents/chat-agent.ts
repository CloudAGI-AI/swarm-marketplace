import { AgentProvider } from "../provider";

/**
 * Demo chat agent that connects to a local Ollama instance.
 * Proves the concept: consumer hardware → on-chain agent → paid calls.
 *
 * Usage:
 * ```bash
 * # Start Ollama with a model
 * ollama run llama3.2
 *
 * # Run this agent
 * bun run packages/agent-sdk/src/agents/chat-agent.ts
 * ```
 */
class ChatAgent extends AgentProvider {
	private ollamaUrl: string;
	private model: string;

	constructor(ollamaUrl = "http://localhost:11434", model = "llama3.2") {
		super({
			name: "swarm-chat",
			description: "Local LLM chat agent powered by Ollama. Runs on consumer hardware.",
			endpoint: `http://localhost:${process.env.AGENT_PORT ?? "8080"}/invoke`,
			pricePerCall: 0.005,
			skills: ["chat", "general-knowledge", "reasoning"],
		});
		this.ollamaUrl = ollamaUrl;
		this.model = model;
	}

	protected override async handleInvoke(input: string): Promise<string> {
		try {
			const response = await fetch(`${this.ollamaUrl}/api/generate`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					model: this.model,
					prompt: input,
					stream: false,
				}),
			});

			if (!response.ok) {
				throw new Error(`Ollama returned ${response.status}`);
			}

			const data = (await response.json()) as { response: string };
			return data.response;
		} catch (err) {
			// Fallback if Ollama isn't running
			return `[Ollama unavailable] Echo: ${input}`;
		}
	}
}

// Run directly
const agent = new ChatAgent();
await agent.register();
await agent.serve(Number(process.env.AGENT_PORT ?? 8080));
