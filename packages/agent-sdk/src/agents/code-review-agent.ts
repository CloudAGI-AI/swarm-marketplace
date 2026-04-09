import { AgentProvider } from "../provider";

/**
 * Code review agent using Ollama's codellama or similar model.
 * Demonstrates a specialized agent on consumer hardware.
 *
 * Usage:
 * ```bash
 * ollama run codellama
 * AGENT_PORT=8081 bun run packages/agent-sdk/src/agents/code-review-agent.ts
 * ```
 */
class CodeReviewAgent extends AgentProvider {
	private ollamaUrl: string;
	private model: string;

	constructor(ollamaUrl = "http://localhost:11434", model = "codellama") {
		super({
			name: "swarm-code-reviewer",
			description: "AI code review agent. Finds bugs, suggests improvements, checks security.",
			endpoint: `http://localhost:${process.env.AGENT_PORT ?? "8081"}/invoke`,
			pricePerCall: 0.01,
			skills: ["code-review", "security-audit", "typescript", "rust", "python"],
		});
		this.ollamaUrl = ollamaUrl;
		this.model = model;
	}

	protected override async handleInvoke(input: string): Promise<string> {
		const systemPrompt = `You are an expert code reviewer. Review the following code for:
1. Bugs and logic errors
2. Security vulnerabilities
3. Performance issues
4. Code style and best practices

Be concise and actionable. Format as a bulleted list.`;

		try {
			const response = await fetch(`${this.ollamaUrl}/api/generate`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					model: this.model,
					prompt: `${systemPrompt}\n\nCode to review:\n${input}`,
					stream: false,
				}),
			});

			if (!response.ok) {
				throw new Error(`Ollama returned ${response.status}`);
			}

			const data = (await response.json()) as { response: string };
			return data.response;
		} catch (err) {
			return `[Ollama unavailable] Unable to review code. Ensure ${this.model} is running.`;
		}
	}
}

const agent = new CodeReviewAgent();
await agent.register();
await agent.serve(Number(process.env.AGENT_PORT ?? 8081));
