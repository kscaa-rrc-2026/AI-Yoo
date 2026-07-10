import 'reflect-metadata';
import express from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { DocumentsService } from './apps/api/src/modules/documents/documents.service';
import { Actor, ClientDocument, DocumentRequest, DocumentRequestStatus, DocumentTypePolicy, StatusHistoryEntry, StalenessStatus } from './apps/api/src/modules/documents/domain';
import { DocumentEvents, DocumentRepository, MalwareScanner, ObjectStorage } from './apps/api/src/modules/documents/documents.ports';

const request: DocumentRequest = { id: 'demo-request', engagementId: 'demo-engagement', clientId: 'demo-client', documentTypeId: 'bank-statement', status: 'pending', isMandatory: true, clientDocumentId: null, receivedAt: null, verifiedAt: null, verifiedBy: null, rejectionReason: null, submissionSource: null };
const documents = new Map<string, ClientDocument>();
const history: StatusHistoryEntry[] = [];
const policy: DocumentTypePolicy = { id: 'bank-statement', allowedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'], maxFileSizeBytes: 15 * 1024 * 1024, validityPeriodMonths: 3 };

const repository: DocumentRepository = {
  transaction: async <T>(work: (repo: DocumentRepository) => Promise<T>) => work(repository),
  getRequest: async (id) => id === request.id ? request : null,
  getClientDocument: async (id) => documents.get(id) ?? null,
  getPolicy: async (id) => id === policy.id ? policy : null,
  createClientDocument: async (input) => { const doc = { ...input, id: randomUUID() }; documents.set(doc.id, doc); return doc; },
  setDocumentStorageUrl: async (id, url) => { const doc = documents.get(id); if (doc) doc.fileUrl = url; },
  activateDocument: async (id) => { const doc = documents.get(id); if (doc) doc.isActive = true; },
  findActiveByHash: async (clientId, hash) => [...documents.values()].find((doc) => doc.clientId === clientId && doc.fileHash === hash && doc.isActive) ?? null,
  findActiveByType: async (clientId, type) => [...documents.values()].filter((doc) => doc.clientId === clientId && doc.documentTypeId === type && doc.isActive),
  markSuperseded: async (ids, supersededById) => ids.forEach((id) => { const doc = documents.get(id); if (doc) { doc.isActive = false; doc.supersededById = supersededById; } }),
  attachDocument: async (_id, documentId, source, receivedAt) => { request.clientDocumentId = documentId; request.receivedAt = receivedAt; request.submissionSource = source; request.status = 'submitted'; return request; },
  transitionRequest: async ({ toStatus, verifiedBy = null, rejectionReason = null }) => { request.status = toStatus; request.verifiedAt = toStatus === 'verified' ? new Date() : null; request.verifiedBy = verifiedBy ?? null; request.rejectionReason = rejectionReason ?? null; return request; },
  appendHistory: async (entry) => { history.push(entry); },
  setStaleness: async (id, status: StalenessStatus) => { const doc = documents.get(id); if (doc) doc.stalenessStatus = status; },
  listActiveDocumentsForStaleness: async () => [...documents.values()].filter((doc) => doc.isActive).map((doc) => ({ ...doc, validityPeriodMonths: policy.validityPeriodMonths })),
};
const storage: ObjectStorage = { putQuarantine: async ({ key }) => ({ url: key }), promoteFromQuarantine: async (key) => ({ url: `mock-gcs://documents/${key.split('/').pop()}` }), deleteQuarantine: async () => undefined };
const events: DocumentEvents = { emit: async () => undefined };
let service: DocumentsService;
const scanner: MalwareScanner = { enqueue: async ({ documentId, actor }) => { setTimeout(() => void service.completeCleanUpload(documentId, actor), 100); } };
service = new DocumentsService(repository, storage, scanner, events);

const staff: Actor = { userId: 'demo-staff', roles: ['staff'], source: 'staff_portal' };
const app = express(); const upload = multer(); app.use(express.json());
app.get('/', (_req, res) => res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Document Workflow Tester</title><style>
body{font:16px system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 18px;color:#172033;background:#f6f8fb}h1{margin-bottom:4px}p{color:#536174}section{background:white;border:1px solid #dbe2ea;border-radius:10px;padding:20px;margin:18px 0}label{display:block;margin:12px 0 5px;font-weight:600}input{box-sizing:border-box;width:100%;padding:9px;border:1px solid #aab7c6;border-radius:6px}button{margin-top:16px;background:#1463d6;color:#fff;border:0;border-radius:6px;padding:10px 15px;font-weight:600;cursor:pointer}button+button{margin-left:8px;background:#52657b}pre{white-space:pre-wrap;word-break:break-word;background:#101828;color:#d0d5dd;padding:14px;border-radius:7px;min-height:90px}#message{font-weight:600}.ok{color:#067647}.error{color:#b42318}</style></head>
<body><h1>Document Workflow Tester</h1><p>Upload a bank statement, then inspect the request state below.</p>
<section><form id="uploadForm"><label for="file">Bank statement (PDF, JPG, or PNG)</label><input id="file" name="file" type="file" accept="application/pdf,image/jpeg,image/png" required>
<label for="asOfDate">Statement date</label><input id="asOfDate" name="asOfDate" type="date" required><button type="submit">Upload document</button><button type="button" id="refresh">Refresh status</button></form><p id="message" aria-live="polite"></p></section>
<section><h2>Current API response</h2><pre id="output">Loading…</pre></section>
<script>
const endpoint='/api/v1/document-requests/demo-request'; const output=document.querySelector('#output'); const message=document.querySelector('#message');
async function refresh(){try{const response=await fetch(endpoint);const data=await response.json();output.textContent=JSON.stringify(data,null,2)}catch(error){output.textContent='Could not reach the server: '+error.message}}
document.querySelector('#refresh').addEventListener('click',refresh);
document.querySelector('#uploadForm').addEventListener('submit',async event=>{event.preventDefault();message.className='';message.textContent='Uploading…';try{const response=await fetch(endpoint+'/uploads',{method:'POST',body:new FormData(event.currentTarget)});const data=await response.json();if(!response.ok)throw new Error(data.message||'Upload failed');message.className='ok';message.textContent='Uploaded. The mock scan finishes in about one second; refreshing…';setTimeout(refresh,700)}catch(error){message.className='error';message.textContent=error.message}});refresh();
</script></body></html>`));
app.get('/api/v1/document-requests/:id', (req, res) => {
  if (req.params.id !== request.id) return res.status(404).json({ message: 'Document request was not found' });
  res.json({ request, documents: [...documents.values()], history });
});
app.post('/api/v1/document-requests/:id/uploads', upload.single('file'), async (req, res, next) => { try { if (!req.file) return res.status(400).json({ message: 'Attach a file using form field "file"' }); res.status(202).json(await service.upload(req.params.id, staff, req.file, req.body.asOfDate)); } catch (error) { next(error); } });
app.get('/api/v1/document-requests/:id/reuse-suggestions', async (req, res, next) => { try { res.json(await service.reuseSuggestions(req.params.id, staff)); } catch (error) { next(error); } });
app.post('/api/v1/document-requests/:id/reuse', async (req, res, next) => { try { res.json(await service.reuse(req.params.id, req.body.clientDocumentId, staff, req.body.overrideStale, req.body.overrideReason)); } catch (error) { next(error); } });
app.patch('/api/v1/document-requests/:id/review', async (req, res, next) => { try { res.json(await service.review(req.params.id, staff, req.body.status as Extract<DocumentRequestStatus, 'verified' | 'rejected'>, req.body.rejectionReason)); } catch (error) { next(error); } });
app.use((error: { status?: number; message?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => res.status(error.status ?? 500).json({ message: error.message ?? 'Unexpected error' }));
app.listen(3000, '127.0.0.1', () => console.log('Part C test server: http://localhost:3000'));
