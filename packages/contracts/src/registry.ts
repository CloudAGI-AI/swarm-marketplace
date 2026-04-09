/**
 * SWARM Agent Registry — wraps 8004-solana SDK
 * Handles agent registration, discovery, and reputation on Solana.
 */
import { Keypair, PublicKey } from "@solana/web3.js";
import {
	SolanaSDK,
	type SolanaSDKConfig,
	type AgentWithMetadata,
	type EnrichedSummary,
	trustTierToString,
} from "8004-solana";
import type { AgentAccount } from "8004-solana";

export interface SwarmRegistryConfig {
	cluster: "devnet" | "mainnet-beta";
	signer?: Keypair;
	rpcUrl?: string;
}

export interface RegisterAgentParams {
	name: string;
	description: string;
	endpoint: string;
	pricePerCall: number;
	skills: string[];
}

export interface SwarmAgent {
	pubkey: string;
	owner: string;
	name: string;
	description: string;
	endpoint: string;
	pricePerCall: number;
	skills: string[];
	reputationScore: number;
	totalFeedbacks: number;
	trustTier: string;
	active: boolean;
}

export class SwarmRegistry {
	private sdk: SolanaSDK;
	private config: SwarmRegistryConfig;

	constructor(config: SwarmRegistryConfig) {
		this.config = config;

		const sdkConfig: SolanaSDKConfig = {
			cluster: config.cluster,
			signer: config.signer,
			rpcUrl: config.rpcUrl,
			useIndexer: true,
			indexerFallback: true,
		};

		this.sdk = new SolanaSDK(sdkConfig);
	}

	/**
	 * Register a new agent on-chain.
	 * Mints a Metaplex Core NFT and initializes ATOM reputation.
	 */
	async registerAgent(params: RegisterAgentParams): Promise<string> {
		if (!this.config.signer) {
			throw new Error("Signer required for registration. Provide a Keypair.");
		}

		// 8004-solana registerAgent(tokenUri?, options?)
		const metadataJson = JSON.stringify({
			name: params.name,
			description: params.description,
			endpoint: params.endpoint,
			pricePerCall: params.pricePerCall,
			skills: params.skills,
			marketplace: "swarm",
		});

		// For MVP: use data URI. Production: upload to IPFS
		const uri = `data:application/json;base64,${Buffer.from(metadataJson).toString("base64")}`;

		const result = await this.sdk.registerAgent(uri);

		if ("asset" in result && result.asset) {
			return new PublicKey(result.asset).toBase58();
		}

		if ("signature" in result) {
			return result.signature;
		}

		throw new Error("Registration failed: no asset address returned");
	}

	/**
	 * Get all registered agents from the registry.
	 */
	async listAgents(): Promise<SwarmAgent[]> {
		const agents = await this.sdk.getAllAgents({ includeFeedbacks: false });
		return agents.map((a) => this.mapAgent(a));
	}

	/**
	 * Get a single agent by its public key.
	 */
	async getAgent(pubkey: string): Promise<SwarmAgent | null> {
		try {
			const pk = new PublicKey(pubkey);
			const agent = await this.sdk.getAgent(pk);
			if (!agent) return null;

			let enriched: EnrichedSummary | null = null;
			try {
				enriched = await this.sdk.getEnrichedSummary(pk);
			} catch {
				// Enriched data may not be available
			}

			return {
				pubkey,
				owner: agent.getOwnerPublicKey().toBase58(),
				name: agent.nft_name ?? "Unknown",
				description: this.extractMetadataValue(agent, "description"),
				endpoint: this.extractMetadataValue(agent, "endpoint"),
				pricePerCall: this.extractPriceFromMetadata(agent),
				skills: [],
				reputationScore: enriched?.averageScore ?? 0,
				totalFeedbacks: enriched?.totalFeedbacks ?? 0,
				trustTier: enriched?.trustTier != null ? trustTierToString(enriched.trustTier) : "unrated",
				active: true,
			};
		} catch {
			return null;
		}
	}

	/**
	 * Submit feedback for an agent after a successful call.
	 */
	async submitFeedback(
		agentPubkey: string,
		score: number,
		comment?: string,
	): Promise<string> {
		if (!this.config.signer) {
			throw new Error("Signer required for feedback submission.");
		}

		const result = await this.sdk.giveFeedback(
			new PublicKey(agentPubkey),
			{
				value: Math.min(100, Math.max(0, Math.round(score))),
				score: Math.min(100, Math.max(0, Math.round(score))),
				tag1: comment ?? "swarm-call",
			},
		);

		if ("signature" in result) {
			return result.signature;
		}

		throw new Error("Feedback submission returned no signature");
	}

	/**
	 * Get the ATOM trust tier for an agent.
	 */
	async getTrustTier(agentPubkey: string): Promise<string> {
		const tier = await this.sdk.getTrustTier(new PublicKey(agentPubkey));
		return tier != null ? trustTierToString(tier) : "unrated";
	}

	private mapAgent(a: AgentWithMetadata): SwarmAgent {
		const account = a.account;
		return {
			pubkey: account.getAssetPublicKey().toBase58(),
			owner: account.getOwnerPublicKey().toBase58(),
			name: account.nft_name ?? "Unknown",
			description: this.extractMetadataValue(account, "description"),
			endpoint: this.extractMetadataValue(account, "endpoint"),
			pricePerCall: this.extractPriceFromMetadata(account),
			skills: [],
			reputationScore: 0,
			totalFeedbacks: Number(account.feedback_count),
			trustTier: "unrated",
			active: true,
		};
	}

	private extractMetadataValue(account: AgentAccount, key: string): string {
		const entry = account.metadata.find((m) => m.key === key);
		return entry?.getValueString() ?? "";
	}

	private extractPriceFromMetadata(account: AgentAccount): number {
		const priceStr = this.extractMetadataValue(account, "pricePerCall");
		return priceStr ? Number.parseFloat(priceStr) : 0;
	}
}
