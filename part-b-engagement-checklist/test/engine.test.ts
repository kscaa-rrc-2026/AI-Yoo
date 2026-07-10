import assert from "node:assert/strict";
import test from "node:test";
import { EngagementChecklistEngine } from "../src/engine.js";
import type { ChecklistTemplate, Client, DocumentRequestSeed, Engagement, EngagementChecklistItem, EngagementRepository, EngagementType, Id, DocumentRequestWriter } from "../src/types.js";

class MemoryRepository implements EngagementRepository {
  readonly clients = new Map<Id, Client>();
  readonly types = new Map<Id, EngagementType>();
  readonly templates = new Map<Id, ChecklistTemplate>();
  readonly engagements = new Map<Id, Engagement>();
  readonly checklist = new Map<Id, EngagementChecklistItem[]>();
  async getClient(id: Id) { return this.clients.get(id); }
  async createClient(client: Client) { this.clients.set(client.id, client); return client; }
  async updateClient(client: Client) { this.clients.set(client.id, client); return client; }
  async getEngagementType(id: Id) { return this.types.get(id); }
  async getTemplate(id: Id) { return this.templates.get(id); }
  async createEngagement(engagement: Engagement) { this.engagements.set(engagement.id, engagement); return engagement; }
  async getEngagement(id: Id) { return this.engagements.get(id); }
  async getChecklistItems(id: Id) { return this.checklist.get(id) ?? []; }
  async createChecklistItems(items: readonly EngagementChecklistItem[]) { this.checklist.set(items[0]!.engagementId, [...items]); }
  async updateChecklistItem(item: EngagementChecklistItem) { const rows = this.checklist.get(item.engagementId)!; const index = rows.findIndex((row) => row.id === item.id); rows[index] = item; return item; }
  async withinTransaction<T>(work: () => Promise<T>) { return work(); }
}

test("clones the selected template and creates a request for every checklist item", async () => {
  const repository = new MemoryRepository();
  repository.clients.set("client", { id: "client", legalName: "Acme Ltd", displayName: "Acme", primaryEmail: "a@acme.test", active: true, createdAt: new Date(), updatedAt: new Date() });
  repository.types.set("type", { id: "type", name: "Annual filing", active: true });
  repository.templates.set("template", { id: "template", engagementTypeId: "type", version: 3, name: "Annual v3", active: true, items: [
    { id: "line-a", documentTypeId: "pan", title: "PAN", mandatory: true, displayOrder: 1 },
    { id: "line-b", documentTypeId: "photo", title: "Photo", mandatory: false, displayOrder: 2 },
  ] });
  const requests: DocumentRequestSeed[] = [];
  const writer: DocumentRequestWriter = {
    async createForEngagement(seeds) { requests.push(...seeds); return seeds.map((seed) => seed.id); },
    async getStatuses(ids) { return new Map(ids.map((id) => [id, "verified" as const])); },
  };
  let serial = 0;
  const engine = new EngagementChecklistEngine(repository, writer, { next: () => `id-${++serial}` }, { now: () => new Date("2026-07-11T00:00:00.000Z") });
  const actor = { userId: "staff", roles: ["staff"] };
  const engagement = await engine.createEngagement(actor, { clientId: "client", engagementTypeId: "type", templateId: "template", name: "FY 2026" });
  assert.equal(engagement.checklistTemplateVersion, 3);
  assert.equal(requests.length, 2);
  assert.deepEqual((await repository.getChecklistItems(engagement.id)).map((item) => item.documentRequestId), requests.map((request) => request.id));
  assert.equal((await engine.getProgress(actor, engagement.id)).completionPercent, 100);
});

test("removes waived and not-applicable mandatory items from the progress denominator", async () => {
  const repository = new MemoryRepository();
  repository.engagements.set("eng", { id: "eng", clientId: "client", engagementTypeId: "type", checklistTemplateId: "template", checklistTemplateVersion: 1, name: "E", status: "active", createdByUserId: "staff", createdAt: new Date(), updatedAt: new Date() });
  repository.checklist.set("eng", [
    { id: "one", engagementId: "eng", templateItemId: "one", documentTypeId: "one", title: "One", mandatory: true, displayOrder: 1, disposition: "required", documentRequestId: "request-one" },
    { id: "two", engagementId: "eng", templateItemId: "two", documentTypeId: "two", title: "Two", mandatory: true, displayOrder: 2, disposition: "required", documentRequestId: "request-two" },
  ]);
  const engine = new EngagementChecklistEngine(repository, { async createForEngagement() { return []; }, async getStatuses() { return new Map([["request-one", "verified" as const], ["request-two", "pending" as const]]); } }, { next: () => "unused" }, { now: () => new Date() });
  const actor = { userId: "staff", roles: ["staff"] };
  await engine.setDisposition(actor, "eng", "two", { disposition: "waived", reason: "Provided in prior filing" });
  assert.deepEqual(await engine.getProgress(actor, "eng"), { totalMandatory: 2, verifiedMandatory: 1, waivedMandatory: 1, notApplicableMandatory: 0, completionPercent: 100 });
});
