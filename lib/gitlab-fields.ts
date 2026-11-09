export type GitlabSelectedProject = {
  id: number;
  pathWithNamespace: string;
};

/** In-memory / API shape — tokens are plaintext after decrypt. */
export type GitlabConnection = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  user?: { id: number; username: string };
  selectedProjectIds: number[];
  selectedProjects: GitlabSelectedProject[];
};
