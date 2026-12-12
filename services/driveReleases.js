const { GoogleAuth } = require('google-auth-library');
const { createHash } = require('node:crypto');

const MAX_APK_BYTES = 150 * 1024 * 1024;
const ID = /^[a-zA-Z0-9_-]{10,200}$/;
const fail = (status, message) => Object.assign(new Error(message), { status, safeReleaseError: true });
let auth;

function folderId() {
  const id = process.env.GOOGLE_DRIVE_RELEASES_FOLDER_ID;
  if (!ID.test(id || '')) throw fail(503, 'Сховище оновлень ще не налаштовано');
  return id;
}

async function driveRequest(path, params = {}, stream = false) {
  folderId();
  auth ||= new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/drive.readonly'] });
  try {
    const client = await auth.getClient();
    return await client.request({
      url: `https://www.googleapis.com/drive/v3/${path}`,
      params: { ...params, supportsAllDrives: true },
      responseType: stream ? 'stream' : 'json', timeout: 120000,
      retry: !stream,
    });
  } catch {
    // Google errors can include credentials and upstream request configuration.
    throw fail(503, 'Не вдалося прочитати Google Drive. Перевірте ключ і доступ до папки');
  }
}

const fields = 'id,name,size,md5Checksum,sha256Checksum,parents,trashed,mimeType';
function validateFile(file) {
  if (!file || file.trashed || !file.parents?.includes(folderId()) || !/\.apk$/i.test(file.name || '') ||
      !Number.isSafeInteger(Number(file.size)) || Number(file.size) < 4 || Number(file.size) > MAX_APK_BYTES ||
      !/^[a-f0-9]{32}$/i.test(file.md5Checksum || '')) {
    throw fail(400, 'Оберіть APK розміром до 150 МБ із налаштованої папки Drive');
  }
  return file;
}

async function getFile(id) {
  if (typeof id !== 'string' || !ID.test(id)) throw fail(400, 'Некоректний ідентифікатор APK');
  return validateFile((await driveRequest(`files/${id}`, { fields })).data);
}

async function listFiles() {
  const files = [];
  let pageToken;
  let pages = 0;
  do {
    const { data } = await driveRequest('files', {
      q: `'${folderId()}' in parents and trashed = false`,
      fields: `nextPageToken,files(${fields})`, pageSize: 100,
      orderBy: 'modifiedTime desc', ...(pageToken ? { pageToken } : {}),
    });
    for (const file of data.files || []) {
      try { validateFile(file); files.push({ id: file.id, name: file.name, size: Number(file.size) }); } catch { /* Ignore non-APK files. */ }
    }
    pageToken = data.nextPageToken;
    pages += 1;
  } while (pageToken && pages < 10 && files.length < 500);
  return files;
}

async function openFile(id) {
  return (await driveRequest(`files/${id}`, { alt: 'media' }, true)).data;
}

async function inspectFile(id) {
  const file = await getFile(id);
  const stream = await openFile(id);
  const sha = createHash('sha256');
  const md5 = createHash('md5');
  let size = 0;
  let magic = Buffer.alloc(0);
  try {
    for await (const chunk of stream) {
      size += chunk.length;
      if (size > MAX_APK_BYTES || size > Number(file.size)) throw fail(400, 'Розмір APK змінився. Завантажте файл заново');
      if (magic.length < 4) magic = Buffer.concat([magic, chunk.subarray(0, 4 - magic.length)]);
      sha.update(chunk); md5.update(chunk);
    }
  } finally { stream.destroy(); }
  const digest = md5.digest('hex');
  const sha256 = sha.digest('hex');
  if (size !== Number(file.size) || digest !== file.md5Checksum || magic.toString('hex') !== '504b0304' ||
      (file.sha256Checksum && file.sha256Checksum !== sha256)) {
    throw fail(400, 'Перевірка APK не пройшла. Завантажте незмінений APK у Drive');
  }
  return { fileId: id, fileName: file.name, size, sha256, md5: digest };
}

module.exports = { listFiles, getFile, openFile, inspectFile, fail, MAX_APK_BYTES };
