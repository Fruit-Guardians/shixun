'use client';

import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { FeedItem } from '#shared';
import { buildReaderFeedLookup, EMPTY_READER_LOOKUP, normalizeLookupUrl } from '../../lib/reader-lookup.ts';
import type { ReaderFeedLookup } from '../../lib/reader-lookup.ts';

export { buildReaderFeedLookup, normalizeLookupUrl };
export type { ReaderFeedLookup };

const ReaderLookupContext = createContext<ReaderFeedLookup>(EMPTY_READER_LOOKUP);

export function ReaderLookupProvider({ items, children }: { items?: readonly FeedItem[]; children: ReactNode }) {
  const value = useMemo(() => buildReaderFeedLookup(items ?? []), [items]);
  return <ReaderLookupContext.Provider value={value}>{children}</ReaderLookupContext.Provider>;
}

export function useReaderLookup(): ReaderFeedLookup {
  return useContext(ReaderLookupContext);
}
