import { credentialManager, type ManagedCredentials, type CredentialIdentity } from "./credential-manager";

export type PublisherCredentials = ManagedCredentials;

export const credentialVault = {
  save: (credentials: Parameters<typeof credentialManager.save>[0]) => credentialManager.save(credentials),
  get: (email: string, identity: CredentialIdentity, environment?: string) => credentialManager.get(email, identity, environment),
  exists: (email: string, identity: CredentialIdentity, environment?: string) => credentialManager.exists(email, identity, environment),
  remove: (email: string, identity: CredentialIdentity, environment?: string) => credentialManager.remove(email, identity, environment),
};
