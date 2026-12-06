export type OAuthDetails = {
  redirect_url?: string | null;
  redirect_to?: string | null;
  client?: { name?: string | null } | null;
  scope?: string[] | null;
};

export type OAuthResult = {
  data: OAuthDetails | null;
  error: { message: string } | null;
};

export type OAuthClient = {
  getAuthorizationDetails: (authorizationId: string) => Promise<OAuthResult>;
  approveAuthorization: (authorizationId: string) => Promise<OAuthResult>;
  denyAuthorization: (authorizationId: string) => Promise<OAuthResult>;
};

