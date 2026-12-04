import { Bundle, ZObject } from 'zapier-platform-core';

import { ApiResponse, BASE_V2, parseOk } from '../client';
import { spaceField } from '../fields';

/** The largest file that `POST /uploadMedia` accepts. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** Reads the file name from a Content-Disposition header, then from the last part of the URL path. */
export const fileNameOf = (url: string, contentDisposition: string | null) => {
  const fromHeader = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(contentDisposition ?? '');
  if (fromHeader) {
    return decode(fromHeader[1].trim());
  }
  try {
    return decode(new URL(url).pathname.split('/').pop() ?? '') || 'file';
  } catch {
    return 'file';
  }
};

const TOO_LARGE = 'The file is larger than 25 MB, the upload limit of Taskade.';

/**
 * The upload endpoint answers 400 today for a `text/plain` or an
 * `application/json` body. Send these two types as `application/octet-stream`
 * until the endpoint accepts them. The file name keeps its extension.
 */
const OCTET_STREAM_TYPES = new Set(['text/plain', 'application/json']);

export const uploadContentType = (contentType: string | null) => {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase();
  if (type === '' || OCTET_STREAM_TYPES.has(type)) {
    return 'application/octet-stream';
  }
  return contentType as string;
};

const perform = async (z: ZObject, bundle: Bundle) => {
  const fileUrl = String(bundle.inputData.file ?? '');

  // Zapier gives a file field as a URL. Download the bytes first. This request
  // goes to the file host, so it carries no Taskade token.
  const file = await z.request({ url: fileUrl, method: 'GET', raw: true, skipThrowForStatus: true });
  const body = file.body as NodeJS.ReadableStream & { destroy?: () => void };
  if (file.status >= 400) {
    body?.destroy?.();
    throw new z.errors.Error(`The download of the file failed with HTTP ${file.status}.`, 'invalid_input', 400);
  }

  // Refuse a file that says it is too large before you read any byte of it.
  if (Number(file.headers.get('content-length')) > MAX_UPLOAD_BYTES) {
    body?.destroy?.();
    throw new z.errors.Error(TOO_LARGE, 'invalid_input', 400);
  }

  // Count the bytes as they arrive, and stop after 25 MB + 1 byte. Leaving the
  // loop with an error closes the stream.
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of body) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_UPLOAD_BYTES) {
      throw new z.errors.Error(TOO_LARGE, 'invalid_input', 400);
    }
    chunks.push(bytes);
  }
  if (size === 0) {
    throw new z.errors.Error('The file is empty.', 'invalid_input', 400);
  }

  const filename =
    String(bundle.inputData.filename ?? '').trim() ||
    fileNameOf(fileUrl, file.headers.get('content-disposition'));

  const response = await z.request({
    url: `${BASE_V2}/uploadMedia`,
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'content-type': uploadContentType(file.headers.get('content-type')),
      authorization: `Bearer ${bundle.authData.access_token}`,
    },
    params: { spaceId: String(bundle.inputData.space_id), filename },
    body: Buffer.concat(chunks, size),
  });

  const data: ApiResponse = parseOk(z, response.json);
  return { ...(data.item ?? {}), filename };
};

export default {
  key: 'upload_file',
  noun: 'File',
  display: {
    label: 'Upload File',
    description:
      'Uploads a file of up to 25 MB to a Taskade workspace or folder, and returns its media ID for Add Knowledge to AI Agent.',
    hidden: false,
  },
  operation: {
    inputFields: [
      spaceField(true),
      {
        key: 'file',
        label: 'File',
        type: 'file',
        required: true,
        helpText: 'The file to upload, for example an email attachment. The limit is 25 MB.',
      },
      {
        key: 'filename',
        label: 'File Name',
        type: 'string',
        required: false,
        helpText: 'The name of the file in Taskade, for example `report.pdf`. If you leave it empty, the app uses the name of the source file.',
      },
    ],
    perform,
    sample: {
      mediaId: '6f1c2a9e-8d4b-4c1e-9a7f-2b3c4d5e6f70',
      fileId: 'space-files/3e2d1c0b-a9f8-4e7d-8c6b-5a4f3e2d1c0b',
      kind: 'document',
      downloadUrl: 'https://example.com/space-files/report.pdf',
      filename: 'report.pdf',
    },
    outputFields: [
      { key: 'mediaId', label: 'Media ID' },
      { key: 'fileId', label: 'File ID' },
      { key: 'kind', label: 'Kind' },
      { key: 'downloadUrl', label: 'Download URL' },
      { key: 'filename', label: 'File Name' },
    ],
  },
};
