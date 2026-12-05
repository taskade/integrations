import { Readable } from 'stream';

import { Bundle, ZObject } from 'zapier-platform-core';

import UploadFile, { fileNameOf, MAX_UPLOAD_BYTES } from '../creates/uploadFile';
import NewAgent from '../triggers/newAgent';

// Each test runs a perform function with a stand-in for the Zapier `z` object,
// so it needs no network and no Taskade account.

interface FakeRequest {
  url: string;
  method: string;
  params?: Record<string, string | undefined>;
  headers?: Record<string, string>;
  body?: unknown;
  raw?: boolean;
  skipThrowForStatus?: boolean;
}

const fakeZ = (respond: (request: FakeRequest) => unknown) => {
  const calls: FakeRequest[] = [];
  const z = {
    request: async (request: FakeRequest) => {
      calls.push(request);
      return respond(request);
    },
    errors: { Error: class extends Error {} },
  } as unknown as ZObject;
  return { z, calls };
};

const fakeBundle = (inputData: Record<string, unknown>) =>
  ({ authData: { access_token: 'token' }, inputData, meta: {} }) as unknown as Bundle;

const agentRows = (total: number) =>
  Array.from({ length: total }, (_, index) => ({
    id: `agent-${index + 1}`,
    name: `Agent ${index + 1}`,
    space_id: 'folder-1',
  }));

describe('trigger: new_agent', () => {
  it('reads one page of 100 agents, because the list is newest first', async () => {
    const { z, calls } = fakeZ(() => ({ status: 200, json: { ok: true, items: agentRows(100) } }));
    const result = await NewAgent.operation.perform(z, fakeBundle({ space_id: 'folder-1' }));
    expect(result).toHaveLength(100);
    expect(result[0]).toEqual({ id: 'agent-1', name: 'Agent 1', folderId: 'folder-1' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://www.taskade.com/api/v1/folders/folder-1/agents');
    expect(calls[0].params).toEqual({ limit: '100', page: '1' });
  });

  it('skips a null row, which the API schema allows', async () => {
    const { z } = fakeZ(() => ({
      status: 200,
      json: { ok: true, items: [null, { id: 'agent-1', name: 'Agent 1', space_id: 'folder-1' }] },
    }));
    const result = await NewAgent.operation.perform(z, fakeBundle({ space_id: 'folder-1' }));
    expect(result).toEqual([{ id: 'agent-1', name: 'Agent 1', folderId: 'folder-1' }]);
  });

  it('names the field "Folder" in its label and its help text', () => {
    const [field] = NewAgent.operation.inputFields;
    expect(field.label).toBe('Folder');
    expect(field.helpText).toBe('The folder to watch for new AI agents.');
  });

  it('has a sample for every output field', () => {
    for (const { key } of NewAgent.operation.outputFields) {
      expect(NewAgent.operation.sample).toHaveProperty(key);
    }
  });
});

// A downloaded file as the raw Zapier response gives it: headers first, and
// the bytes as a stream. `read` counts the bytes that the stream gave out.
const download = (
  chunks: Buffer[],
  headers: Record<string, string> = {},
  status = 200,
) => {
  const read = { bytes: 0 };
  const body = Readable.from(
    (function* () {
      for (const chunk of chunks) {
        read.bytes += chunk.length;
        yield chunk;
      }
    })(),
  );
  return {
    read,
    response: {
      status,
      body,
      headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    },
  };
};

const uploaded = {
  mediaId: 'media-1',
  fileId: 'space-files/abc',
  kind: 'document',
  downloadUrl: 'https://example.com/space-files/abc',
};

const uploadZ = (file: { response: unknown }) =>
  fakeZ((request) => (request.raw ? file.response : { status: 200, json: { ok: true, item: uploaded } }));

const MB = 1024 * 1024;

describe('action: upload_file', () => {
  it('downloads the file, then sends its bytes to POST /uploadMedia', async () => {
    const bytes = Buffer.from('%PDF-1.7 example');
    const file = download([bytes], {
      'content-type': 'application/pdf',
      'content-disposition': 'attachment; filename="Q3 report.pdf"',
    });
    const { z, calls } = uploadZ(file);
    const result = await UploadFile.operation.perform(
      z,
      fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/download/123' }),
    );
    expect(result).toEqual({ ...uploaded, filename: 'Q3 report.pdf' });

    // The download carries no Taskade token.
    expect(calls[0].url).toBe('https://files.example.com/download/123');
    expect(calls[0].headers).toBeUndefined();

    expect(calls[1].url).toBe('https://www.taskade.com/api/v2/uploadMedia');
    expect(calls[1].method).toBe('POST');
    expect(calls[1].params).toEqual({ spaceId: 'folder-1', filename: 'Q3 report.pdf' });
    expect(calls[1].headers).toEqual(
      expect.objectContaining({ 'content-type': 'application/pdf', authorization: 'Bearer token' }),
    );
    expect(calls[1].body).toEqual(bytes);
  });

  it('uses the File Name input when it is set', async () => {
    const { z, calls } = uploadZ(download([Buffer.from('x')]));
    await UploadFile.operation.perform(
      z,
      fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/a.bin', filename: 'notes.txt' }),
    );
    expect(calls[1].params).toEqual({ spaceId: 'folder-1', filename: 'notes.txt' });
    expect(calls[1].headers).toEqual(expect.objectContaining({ 'content-type': 'application/octet-stream' }));
  });

  it.each(['text/plain; charset=utf-8', 'application/json'])(
    'sends a %s file as application/octet-stream and keeps its name',
    async (type) => {
      const file = download([Buffer.from('{"a":1}')], {
        'content-type': type,
        'content-disposition': 'attachment; filename="data.txt"',
      });
      const { z, calls } = uploadZ(file);
      const result = await UploadFile.operation.perform(
        z,
        fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/download/1' }),
      );
      expect(calls[1].headers).toEqual(expect.objectContaining({ 'content-type': 'application/octet-stream' }));
      expect(calls[1].params).toEqual({ spaceId: 'folder-1', filename: 'data.txt' });
      expect(result).toEqual(expect.objectContaining({ filename: 'data.txt' }));
    },
  );

  it('uploads a file of exactly 25 MB', async () => {
    const { z, calls } = uploadZ(download([Buffer.alloc(MAX_UPLOAD_BYTES)]));
    await UploadFile.operation.perform(z, fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/a.zip' }));
    expect((calls[1].body as Buffer).length).toBe(MAX_UPLOAD_BYTES);
  });

  it('refuses a file whose Content-Length is over 25 MB before it reads the bytes', async () => {
    const file = download([Buffer.alloc(MB)], { 'content-length': String(MAX_UPLOAD_BYTES + 1) });
    const { z, calls } = uploadZ(file);
    await expect(
      UploadFile.operation.perform(z, fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/big.zip' })),
    ).rejects.toThrow('larger than 25 MB');
    expect(file.read.bytes).toBe(0);
    expect(calls).toHaveLength(1);
  });

  it('stops the download after 25 MB when the file has no Content-Length', async () => {
    const file = download(Array.from({ length: 40 }, () => Buffer.alloc(MB)));
    const { z, calls } = uploadZ(file);
    await expect(
      UploadFile.operation.perform(z, fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/big.zip' })),
    ).rejects.toThrow('larger than 25 MB');
    expect(file.read.bytes).toBeLessThanOrEqual(26 * MB);
    expect(calls).toHaveLength(1);
  });

  it('refuses an empty file before it calls Taskade', async () => {
    const { z, calls } = uploadZ(download([]));
    await expect(
      UploadFile.operation.perform(z, fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/empty' })),
    ).rejects.toThrow('The file is empty.');
    expect(calls).toHaveLength(1);
  });

  it('closes the download stream when the download fails', async () => {
    const file = download([Buffer.from('not found')], {}, 404);
    const { z } = uploadZ(file);
    await expect(
      UploadFile.operation.perform(z, fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/gone' })),
    ).rejects.toThrow('HTTP 404');
    expect((file.response.body as Readable).destroyed).toBe(true);
  });

  it('closes the download stream when Content-Length is over 25 MB', async () => {
    const file = download([Buffer.alloc(MB)], { 'content-length': String(MAX_UPLOAD_BYTES + 1) });
    const { z } = uploadZ(file);
    await expect(
      UploadFile.operation.perform(z, fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/big.zip' })),
    ).rejects.toThrow('larger than 25 MB');
    expect((file.response.body as Readable).destroyed).toBe(true);
  });

  it('shows its own message when the download fails', async () => {
    const { z, calls } = uploadZ(download([], {}, 404));
    await expect(
      UploadFile.operation.perform(z, fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/gone' })),
    ).rejects.toThrow('The download of the file failed with HTTP 404.');
    expect(calls[0].skipThrowForStatus).toBe(true);
    expect(calls).toHaveLength(1);
  });

  it('shows the Taskade error message when the API refuses the upload', async () => {
    const { z } = fakeZ((request) =>
      request.raw ? download([Buffer.from('x')]).response : { status: 200, json: { ok: false, message: 'Forbidden' } },
    );
    await expect(
      UploadFile.operation.perform(z, fakeBundle({ space_id: 'folder-1', file: 'https://files.example.com/a.txt' })),
    ).rejects.toThrow('Forbidden');
  });

  it('has a sample for every output field', () => {
    for (const { key } of UploadFile.operation.outputFields) {
      expect(UploadFile.operation.sample).toHaveProperty(key);
    }
  });

  it.each([
    ['https://files.example.com/path/report%20final.pdf', null, 'report final.pdf'],
    ['https://files.example.com/download', "attachment; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf", 'résumé.pdf'],
    ['https://files.example.com/', null, 'file'],
    ['not a url', null, 'file'],
  ])('names the file from %s', (url, disposition, expected) => {
    expect(fileNameOf(url, disposition)).toBe(expected);
  });
});
