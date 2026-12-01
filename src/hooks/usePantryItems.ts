import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { database } from '@/database';
import type { PantryItem, User } from '@/database/models';
import { observePantryItems } from '@/database/repositories/pantryItems';

type Loaded = { key: string; items: PantryItem[] };

export function usePantryItems(elderlyId: string | null) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [users, setUsers] = useState<ReadonlyMap<string, string>>(new Map());

  useEffect(() => {
    if (!elderlyId) {
      return undefined;
    }
    const subscription = observePantryItems(elderlyId).subscribe((items) => {
      // Copia del array: así cada emisión es un valor nuevo aunque los modelos sean los mismos.
      setLoaded({ key: elderlyId, items: [...items] });
    });
    return () => subscription.unsubscribe();
  }, [elderlyId]);

  const items = useMemo(
    () => (loaded && loaded.key === elderlyId ? loaded.items : []),
    [loaded, elderlyId],
  );

  const userIdsKey = useMemo(() => {
    const ids = new Set<string>();
    for (const item of items) {
      ids.add(item.addedBy);
      if (item.boughtBy) {
        ids.add(item.boughtBy);
      }
    }
    return [...ids].sort().join(',');
  }, [items]);

  useEffect(() => {
    if (!userIdsKey) {
      return undefined;
    }
    const subscription = database
      .get<User>('users')
      .query(Q.where('id', Q.oneOf(userIdsKey.split(','))))
      .observe()
      .subscribe((rows) => {
        setUsers(
          new Map(
            rows.map((user) => [user.id, `${user.firstName} ${user.lastName}`.trim()] as const),
          ),
        );
      });
    return () => subscription.unsubscribe();
  }, [userIdsKey]);

  return {
    items,
    isLoading: elderlyId !== null && (loaded === null || loaded.key !== elderlyId),
    nameOf: (userId: string | null) => (userId ? (users.get(userId) ?? null) : null),
  };
}
