import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { ImportWorkspaceResult } from '../application/imports/import.use-cases';
import {
  MAX_IMPORT_DOCUMENTS,
  MAX_IMPORT_FOLDERS,
  MAX_SINGLE_FILE_BYTES,
} from '../domain/services/import-parser';
import { requireSession } from '../infrastructure/auth/session-provider';
import { createServerContainer } from './container';

const UNAUTHORIZED_MSG = 'Unauthorized: please sign in to import notes.';

const importWorkspaceSchema = z.object({
  targetFolderId: z.string().min(1).nullable().optional(),
  folders: z.array(z.string().min(1).max(1000)).max(MAX_IMPORT_FOLDERS),
  documents: z
    .array(
      z.object({
        folderPath: z.string().min(1).max(1000).nullable(),
        title: z.string().min(1).max(200),
        rawContent: z.string().max(MAX_SINGLE_FILE_BYTES),
      }),
    )
    .max(MAX_IMPORT_DOCUMENTS),
});

export const importWorkspaceFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof importWorkspaceSchema>) =>
    importWorkspaceSchema.parse(input),
  )
  .handler(async ({ data }): Promise<ImportWorkspaceResult> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { imports } = createServerContainer();
    return await imports.importWorkspace(currentUser.id, data);
  });
