import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		globals: true,
		environment: "node",
		include: ["packages/**/tests/**/*.test.ts", "packages/**/*.test.ts"],
		testTimeout: 30_000,
	},
	resolve: {
		alias: {
			"@swarm/server": "./packages/server/src",
			"@swarm/agent-sdk": "./packages/agent-sdk/src",
		},
	},
});
