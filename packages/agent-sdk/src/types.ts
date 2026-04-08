export interface AgentConfig {
	name: string;
	description: string;
	endpoint: string;
	pricePerCall: number; // USDC amount (e.g., 0.01 = 1 cent)
	skills: string[];
	wallet?: string; // Solana keypair path or base58 secret key
}

export interface AgentMetadata {
	name: string;
	description: string;
	endpoint: string;
	pricePerCall: number;
	skills: string[];
	owner: string; // Solana pubkey
	registeredAt: number;
	totalCalls: number;
	reputationScore: number;
	active: boolean;
}

export interface X402PaymentRequest {
	x402Version: number;
	error: "payment_required";
	payment: {
		resource: string;
		amount: string; // USDC micro-units (6 decimals)
		accepted: string[];
		recipient: string; // Solana pubkey
		network: string;
	};
}

export interface X402PaymentProof {
	transaction: string; // base64-encoded signed transaction
	network: string;
}
