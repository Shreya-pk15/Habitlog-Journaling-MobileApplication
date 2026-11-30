import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createEntry,
  deleteEntry,
  getEntry,
  listEntries,
  listTags,
  updateEntry,
  saveDraft,
  getDraft,
  deleteDraft,
  getSetting,
  setSetting,
} from '../db/entries';
import {
  CreateEntryInput,
  DraftPayload,
  Entry,
  ListEntriesFilter,
  UpdateEntryInput,
} from '../db/types';

interface EntriesContextValue {
  entries: Entry[];
  tags: string[];
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
  create: (input: CreateEntryInput) => Promise<Entry>;
  update: (id: string, input: UpdateEntryInput) => Promise<Entry | null>;
  remove: (id: string) => Promise<boolean>;
  get: (id: string) => Promise<Entry | null>;
  searchEntries: (filter?: ListEntriesFilter) => Promise<Entry[]>;
}

const EntriesContext = createContext<EntriesContextValue | null>(null);

export function EntriesProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [fetchedEntries, fetchedTags] = await Promise.all([
        listEntries(),
        listTags(),
      ]);
      setEntries(fetchedEntries);
      setTags(fetchedTags);
    } catch (err: any) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleCreate = useCallback(
    async (input: CreateEntryInput) => {
      const created = await createEntry(input);
      await refresh();
      return created;
    },
    [refresh]
  );

  const handleUpdate = useCallback(
    async (id: string, input: UpdateEntryInput) => {
      const updated = await updateEntry(id, input);
      await refresh();
      return updated;
    },
    [refresh]
  );

  const handleRemove = useCallback(
    async (id: string) => {
      const success = await deleteEntry(id);
      await refresh();
      return success;
    },
    [refresh]
  );

  const handleGet = useCallback(async (id: string) => {
    return await getEntry(id);
  }, []);

  const handleSearch = useCallback(async (filter?: ListEntriesFilter) => {
    return await listEntries(filter);
  }, []);

  const value = {
    entries,
    tags,
    isLoading,
    error,
    refresh,
    create: handleCreate,
    update: handleUpdate,
    remove: handleRemove,
    get: handleGet,
    searchEntries: handleSearch,
  };

  return <EntriesContext.Provider value={value}>{children}</EntriesContext.Provider>;
}

export function useEntries() {
  const context = useContext(EntriesContext);
  if (!context) {
    throw new Error('useEntries must be used within an EntriesProvider');
  }
  return context;
}

export function useEntry(id?: string) {
  const { entries, refresh, get, update, remove } = useEntries();
  const [entry, setEntry] = useState<Entry | null>(
    id ? entries.find((e) => e.id === id) ?? null : null
  );
  const [isLoading, setIsLoading] = useState(Boolean(id));

  const load = useCallback(async () => {
    if (!id) {
      setEntry(null);
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const found = await get(id);
      setEntry(found);
    } finally {
      setIsLoading(false);
    }
  }, [id, get]);

  useEffect(() => {
    load();
  }, [load]);

  return {
    entry,
    isLoading,
    reload: load,
    update: useCallback(
      (input: UpdateEntryInput) => (id ? update(id, input) : Promise.resolve(null)),
      [id, update]
    ),
    remove: useCallback(() => (id ? remove(id) : Promise.resolve(false)), [id, remove]),
  };
}

export {
  saveDraft,
  getDraft,
  deleteDraft,
  getSetting,
  setSetting,
};

