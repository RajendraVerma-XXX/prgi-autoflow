import { credentialManager } from "./credential-manager";

export interface PublisherCredentials {
  email: string;
  mobile: string;
  password: string;
}

export class PublisherCredentialVault {
  async save(credentials: PublisherCredentials): Promise<void> {
    await credentialManager.save({ ...credentials, identity: "invitedPublisher" });
  }

  async get(expectedEmail?: string, environment?: string): Promise<PublisherCredentials> {
    if (!expectedEmail) {
      throw new Error("Publisher email is required to retrieve the matching secure credential.");
    }
    const credentials = await credentialManager.get(expectedEmail, "invitedPublisher", environment);
    return {
      email: credentials.email,
      mobile: credentials.mobile,
      password: credentials.password,
    };
  }

  async clear(email: string, environment?: string): Promise<void> {
    await credentialManager.remove(email);
  }

  async exists(email: string, environment?: string): Promise<boolean> {
    return credentialManager.exists(email, "invitedPublisher", environment);
  }
}

export const publisherCredentialVault = new PublisherCredentialVault();
