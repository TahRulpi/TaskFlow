import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { gql } from './api';
import type { Player } from './types';

const PLAYER_QUERY = /* GraphQL */ `
  query Player {
    player {
      level totalXp xpIntoLevel xpForNextLevel
      currentStreak longestStreak questsCompleted epicCompleted
      badges { id name icon description earnedAt }
      weeklyXp { day xp }
      coins
      loadout { theme frame }
    }
  }
`;

interface PlayerState {
  player: Player | null;
  refresh(): Promise<void>;
}

const PlayerContext = createContext<PlayerState | null>(null);

/** Shares the player's level, XP and badges between the top bar, board and profile. */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const [player, setPlayer] = useState<Player | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await gql<{ player: Player }>(PLAYER_QUERY);
      setPlayer(data.player);
    } catch {
      // Not fatal: the rest of the app works without the profile.
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // The equipped shop theme recolours the whole app through CSS variables.
  const theme = player?.loadout.theme ?? 'theme-sakura';
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  return <PlayerContext.Provider value={{ player, refresh }}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerState {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside <PlayerProvider>');
  return ctx;
}
