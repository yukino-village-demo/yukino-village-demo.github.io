// The town desk's consultation requests: the rules the desk's form uses, on the town's
// own page and in the window other sites open on this town's site.
//
// This demo town has no server, so a sent request stays in this browser, on this town's
// site only, where the page's "Desk inbox (demo)" shows exactly what the desk would get.
// A real town would send it to its own server in submit().

/**
 * Checks, sends and lists consultation requests for one town's desk.
 */
export class ConsultStore {
  /**
   * What a request can be about.
   */
  static TOPICS = {
    support: "Support for movers",
    house_viewing: "Viewing a house",
    trial_stay: "A trial stay",
    schools_and_childcare: "Schools and childcare",
    other: "Something else",
  };

  /**
   * How the desk can talk with the visitor.
   */
  static FORMATS = {
    online: "Online video call",
    phone: "Phone call",
    visit: "Visit the desk",
  };

  /**
   * How long the demo inbox keeps a request in this browser.
   */
  static KEEP_DAYS = 7;

  /**
   * :param town: The town's published data (TOWN from town-data.js).
   * :param storage: Where sent requests are kept, such as localStorage, or null.
   */
  constructor(town, storage = ConsultStore.defaultStorage()) {
    this.town = town;
    this.storage = storage;
  }

  /**
   * The browser's localStorage when the page may use it, else null.
   *
   * :return: The storage or null.
   */
  static defaultStorage() {
    try {
      return globalThis.localStorage || null;
    } catch {
      return null;
    }
  }

  /**
   * The ids of the town's houses, for the request's house field.
   *
   * :return: The ids.
   */
  houseIds() {
    return this.town.houses.map((house) => house.id);
  }

  /**
   * Check a request before any form is shown.
   *
   * :param request: topic, format, and optional houseId and situation.
   * :return: The desk's reason when it cannot take the request, or "" when it can.
   */
  problem(request) {
    if (!Object.hasOwn(ConsultStore.TOPICS, request.topic)) {
      return `The desk takes requests about: ${Object.values(ConsultStore.TOPICS).join(", ")}.`;
    }
    if (!this.town.desk.formats.includes(request.format)) {
      return `${this.town.desk.name} offers ${this.town.desk.formats.map((format) => ConsultStore.FORMATS[format]).join(", ")}.`;
    }
    if (request.houseId && !this.houseIds().includes(request.houseId)) {
      return `${this.town.name} has no house ${request.houseId}.`;
    }
    if (request.topic === "house_viewing" && !request.houseId) {
      return "Say which house to view, by its id from the listing.";
    }
    return "";
  }

  /**
   * The lines a visitor checks before sending: what the request is about.
   *
   * :param request: The request.
   * :return: Label and value pairs.
   */
  summaryLines(request) {
    const lines = [
      ["Desk", this.town.desk.name],
      ["About", ConsultStore.TOPICS[request.topic]],
    ];
    if (request.houseId) {
      const house = this.town.houses.find((entry) => entry.id === request.houseId);
      lines.push(["House", `${house.id} · ${house.title}`]);
    }
    lines.push(["How", ConsultStore.FORMATS[request.format]]);
    lines.push(["Reply", `Within ${this.town.desk.replyDays} working days, ${this.town.desk.hours}`]);
    return lines;
  }

  /**
   * Check the visitor's own details, as the desk's form does.
   *
   * :param details: name, email and optional phone.
   * :return: A message for each field with a problem; empty when all is fine.
   */
  static detailErrors(details) {
    const errors = {};
    if (!String(details.name || "").trim()) {
      errors.name = "Enter the name the desk should use.";
    }
    const email = String(details.email || "").trim();
    if (!email) {
      errors.email = "Enter an email address for the desk's reply.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Enter an email address like name@example.com.";
    }
    const phone = String(details.phone || "").trim();
    if (phone && !/^[0-9+()\-\s]{6,20}$/.test(phone)) {
      errors.phone = "Enter a phone number with digits only, or leave it empty.";
    }
    return errors;
  }

  /**
   * Make a reference for a request, such as KR-261222-4821.
   *
   * :param now: The time it is sent.
   * :return: The reference.
   */
  reference(now) {
    const day = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const random = new Uint16Array(1);
    globalThis.crypto.getRandomValues(random);
    return `${this.town.code}-${day}-${String(random[0] % 10000).padStart(4, "0")}`;
  }

  /**
   * Send a request to the desk. In this demo it is kept in this browser's inbox.
   *
   * :param request: The checked request.
   * :param details: The visitor's checked details.
   * :param from: Where it came from, such as "this page" or another site's host.
   * :return: The reference and what was sent, without the visitor's details.
   */
  submit(request, details, from) {
    const now = new Date();
    const reference = this.reference(now);
    const entry = {
      reference: reference,
      sentAt: now.toISOString(),
      from: from,
      topic: ConsultStore.TOPICS[request.topic],
      houseId: request.houseId || null,
      format: ConsultStore.FORMATS[request.format],
      situation: request.situation || null,
      question: request.question || null,
      name: String(details.name).trim(),
      email: String(details.email).trim(),
      phone: String(details.phone || "").trim() || null,
    };
    this.save([entry, ...this.inbox()]);
    return {
      reference: reference,
      summary: `${entry.topic}${entry.houseId ? ` (${entry.houseId})` : ""}, by ${entry.format.toLowerCase()}. ${this.town.desk.name} replies within ${this.town.desk.replyDays} working days.`,
    };
  }

  /**
   * The requests sent from this browser in the last few days, newest first.
   *
   * :return: The kept requests.
   */
  inbox() {
    if (!this.storage) {
      return [];
    }
    let entries = [];
    try {
      entries = JSON.parse(this.storage.getItem(this.key()) || "[]");
    } catch {
      entries = [];
    }
    const oldest = Date.now() - ConsultStore.KEEP_DAYS * 86400000;
    return Array.isArray(entries) ? entries.filter((entry) => Date.parse(entry.sentAt) > oldest) : [];
  }

  /**
   * Remove every kept request from this browser.
   */
  clear() {
    this.storage?.removeItem(this.key());
  }

  /**
   * Keep the requests in this browser.
   *
   * :param entries: The requests to keep.
   */
  save(entries) {
    this.storage?.setItem(this.key(), JSON.stringify(entries.slice(0, 20)));
  }

  /**
   * The storage key for this town's demo inbox.
   *
   * :return: The key.
   */
  key() {
    return `engawa-demo-desk-${this.town.id}`;
  }
}
