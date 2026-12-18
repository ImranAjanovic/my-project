export type Team = 'White' | 'Black';
export type MatchStatus = 'scheduled' | 'cancelled' | 'completed';
export type VotingStatus = 'not_open' | 'open' | 'closed';
export type CheckinStatus = 'coming' | 'cant_play';

export interface AuthUser {
  id: string;
  name: string;
  team: Team;
  bio: string;
  avatarUrl: string | null;
  isAdmin: boolean;
}

export interface MatchStats {
  gamesPlayed: number;
  whiteWins: number;
  blackWins: number;
  draws: number;
  whiteGoals: number;
  blackGoals: number;
  totalGoals: number;
}

export interface MatchRecord {
  id: string;
  startsAt: string;
  stadium: string;
  status: MatchStatus;
  whiteGoals: number | null;
  blackGoals: number | null;
  votingStatus: VotingStatus;
  mvpPlayerId: string | null;
  mvpName: string | null;
  mvpTeam: Team | null;
  mvpAvatarUrl: string | null;
}

export interface PlayerSummary {
  id: string;
  name: string;
  team: Team;
  bio: string;
  avatarUrl: string | null;
  gamesPlayed: number;
  mvpCount: number;
  isAdmin?: boolean;
}

export interface VoteTallyItem {
  candidateId: string;
  candidateName: string;
  candidateTeam: Team;
  candidateAvatarUrl: string | null;
  voteCount: number;
}
