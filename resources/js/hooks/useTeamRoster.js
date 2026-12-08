import { useState, useEffect } from 'react';

const createUid = () => (
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
);

export const useTeamRoster = () => {
  const [roster, setRoster] = useState(() => {
    try {
      const saved = localStorage.getItem('tacticbord_roster');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('tacticbord_roster', JSON.stringify(roster));
  }, [roster]);

  const addPlayer = (player) => {
    setRoster(prev => [...prev, { ...player, id: createUid() }]);
  };

  const addPlayers = (newPlayers) => {
    setRoster(prev => {
      const mapped = newPlayers.map(p => ({
        ...p,
        id: createUid()
      }));
      return [...prev, ...mapped];
    });
  };

  const deletePlayer = (id) => {
    setRoster(prev => prev.filter(p => p.id !== id));
  };

  return { roster, addPlayer, addPlayers, deletePlayer };
};
