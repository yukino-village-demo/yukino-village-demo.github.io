// The town's page: its estimate form, its desk form and its demo inbox. The houses, the
// rules and the life section are written into index.html from town-data.js when the site
// is built. The assistant calls the same operations as the page (site-actions.js).
import { TOWN } from "./town-data.js";
import { SupportRules } from "./support-rules.js";
import { HouseSearch } from "./house-search.js";
import { ConsultStore } from "./consult-store.js";
import { TownGuide } from "./town-guide.js";
import { Format } from "./format.js";

/**
 * Connects the town page's forms to the town's rules, and gives the assistant the same
 * operations.
 */
export class TownPage {
  /**
   * :param doc: The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    this.town = TOWN;
    this.rules = new SupportRules(TOWN);
    this.search = new HouseSearch(TOWN);
    this.desk = new ConsultStore(TOWN);
  }

  /**
   * Connect the forms and buttons, and open the desk form when the address asks for it.
   */
  start() {
    const estimateForm = this.doc.querySelector("#estimate-form");
    estimateForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.showEstimate(this.readEstimateForm());
    });
    const deskForm = this.doc.querySelector("#desk-form");
    deskForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.sendFromPage();
    });
    this.doc.querySelector("#desk-inbox-clear")?.addEventListener("click", () => {
      this.desk.clear();
      this.showInbox();
    });
    for (const button of this.doc.querySelectorAll("[data-estimate-house]")) {
      button.addEventListener("click", () => this.estimateHouse(button.dataset.estimateHouse));
    }
    for (const button of this.doc.querySelectorAll("[data-ask-house]")) {
      button.addEventListener("click", () => this.askAboutHouse(button.dataset.askHouse));
    }
    this.showInbox();
    // Show the example household's estimate at once, so the numbers are on the page.
    if (estimateForm) {
      this.showEstimate(this.readEstimateForm());
    }
    this.applyAddress(this.doc.location ? this.doc.location.hash : "");
    // A request sent from another site's window on this site shows up here too.
    globalThis.addEventListener?.("storage", () => this.showInbox());
  }

  // ----- Operations the assistant shares with the page -----

  /**
   * Read the town's guide, with links to this page.
   *
   * :return: The guide.
   */
  readGuide() {
    return TownGuide.read(this.town, this.pageUrl());
  }

  /**
   * Find houses for a household, with links to each house on this page.
   *
   * :param criteria: The search criteria (HouseSearch.find).
   * :return: The search result.
   */
  findHouses(criteria) {
    return TownPage.withLinks(this.search.find(criteria), this.pageUrl());
  }

  /**
   * Estimate the support for a household, and for one house if it names one.
   *
   * :param args: The household's facts and an optional houseId.
   * :return: The estimate, or {ok: false, reason}.
   */
  estimate(args) {
    const { houseId, ...facts } = args;
    return this.rules.estimate(facts, houseId || null);
  }

  /**
   * Fill in the desk form's topic, house and format for the visitor, who then types their
   * own details and sends it.
   *
   * :param args: topic, format, and optional houseId, situation and question.
   * :return: What was filled in, or {ok: false, reason} when the desk cannot take it.
   */
  prepareConsultation(args) {
    const problem = this.desk.problem(args);
    if (problem) {
      return { ok: false, reason: problem };
    }
    const form = this.doc.querySelector("#desk-form");
    form.elements.topic.value = args.topic;
    form.elements.houseId.value = args.houseId || "";
    form.elements.format.value = args.format;
    form.elements.situation.value = args.situation || "";
    form.elements.question.value = args.question || "";
    this.doc.querySelector("#desk")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    return {
      ok: true,
      filled: Object.fromEntries(this.desk.summaryLines(args)),
      note: "The desk form on this page is filled in. The visitor types their own name and email there and presses Send: never ask for them in the chat.",
    };
  }

  // ----- The page's own forms -----

  /**
   * The page's address without its fragment.
   *
   * :return: The address.
   */
  pageUrl() {
    const href = this.doc.location?.href || this.doc.URL || "https://example.invalid/";
    return href.split("#")[0];
  }

  /**
   * Add a link to each house on the page.
   *
   * :param result: A search result.
   * :param pageUrl: The page's address.
   * :return: The result with links.
   */
  static withLinks(result, pageUrl) {
    const add = (house) => ({ ...house, link: new URL(`#house-${house.id}`, pageUrl).href });
    return { ...result, matches: result.matches.map(add), nearMisses: result.nearMisses.map(add) };
  }

  /**
   * Read the estimate form.
   *
   * :return: The household's facts and the chosen house.
   */
  readEstimateForm() {
    const form = this.doc.querySelector("#estimate-form");
    const ages = String(form.elements.children.value || "")
      .split(/[,、\s]+/)
      .filter(Boolean)
      .map(Number)
      .filter((age) => Number.isInteger(age) && age >= 0 && age < 30);
    return {
      adults: Number(form.elements.adults.value),
      childrenAges: ages,
      yearsIn23Wards: Number(form.elements.years.value),
      livedThereLastYear: form.elements.lastYear.checked,
      work: form.elements.work.value || "undecided",
      houseId: form.elements.house.value || null,
    };
  }

  /**
   * Fill in the estimate form for one house and show its estimate.
   *
   * :param houseId: The house's id.
   */
  estimateHouse(houseId) {
    const form = this.doc.querySelector("#estimate-form");
    form.elements.house.value = houseId;
    this.showEstimate(this.readEstimateForm());
    this.doc.querySelector("#estimate")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  /**
   * Open the desk form about one house.
   *
   * :param houseId: The house's id.
   */
  askAboutHouse(houseId) {
    this.prepareConsultation({ topic: "house_viewing", houseId: houseId, format: "online" });
    this.doc.querySelector("#desk-form")?.elements.name.focus();
  }

  /**
   * Show an estimate under the estimate form.
   *
   * :param args: The household's facts and an optional houseId.
   */
  showEstimate(args) {
    const result = this.estimate(args);
    const box = this.doc.querySelector("#estimate-result");
    box.replaceChildren();
    if (!result.ok) {
      box.append(Format.element("p", result.reason, "notice"));
      return;
    }
    const table = Format.element("table", "", "rules-table");
    const head = Format.element("tr");
    for (const label of ["Programme", "For you", "Amount"]) {
      head.append(Format.element("th", label));
    }
    table.append(head);
    const programs = [...result.householdPrograms, ...(result.house ? result.house.houseSupport : [])];
    for (const program of programs) {
      const row = Format.element("tr", "", `status-${program.status}`);
      const name = Format.element("td");
      name.append(Format.element("strong", program.name), Format.element("span", ` ${program.nameJa}`, "ja"));
      if (program.missed.length) {
        name.append(Format.element("small", `Missing: ${program.missed.join("; ")}`));
      }
      if (program.unknown.length) {
        name.append(Format.element("small", `Not known yet: ${program.unknown.join("; ")}`));
      }
      const chip = Format.element("td", "", "chip-cell");
      chip.append(Format.element("span", Format.status(program.status), `status-chip ${program.status}`));
      row.append(name, chip, Format.element("td", program.status === "does_not_qualify" ? "—" : Format.yenFull(program.amountYen), "num"));
      table.append(row);
    }
    box.append(table);
    const total = Format.element("div", "", "estimate-total");
    if (result.house) {
      total.append(
        TownPage.line(`${result.house.id}: price and repairs`, Format.yenFull(result.house.totalYen)),
        TownPage.line("Support you likely qualify for", `− ${Format.yenFull(result.house.supportYen)}`),
        TownPage.line("What you would pay", Format.yenFull(result.house.youWouldPayYen), "big"),
      );
      if (result.house.supportLeftOverYen) {
        total.append(TownPage.line("Support left over", Format.yenFull(result.house.supportLeftOverYen)));
      }
    } else {
      total.append(TownPage.line("Household support you likely qualify for", Format.yenFull(result.likelyTotalYen), "big"));
    }
    box.append(total);
    for (const change of result.ifWorkPlanChanges) {
      const difference = `${Format.yenFull(Math.abs(change.changeYen))} ${change.changeYen > 0 ? "more" : "less"}`;
      box.append(Format.element("p", `If ${change.meaning}: ${Format.yenFull(change.likelyTotalYen)} in household support (${difference}).`, "what-if"));
    }
    box.append(Format.element("p", "Worked out in this browser by the town's published rules. Nothing you typed was sent anywhere.", "fineprint"));
  }

  /**
   * Make one label and value line of the estimate's total.
   *
   * :param label: The label.
   * :param value: The value.
   * :param className: An extra class, or "".
   * :return: The line.
   */
  static line(label, value, className = "") {
    const line = Format.element("p", "", `total-line ${className}`.trim());
    line.append(Format.element("span", label), Format.element("strong", value, "num"));
    return line;
  }

  /**
   * Send the desk form from this page.
   */
  sendFromPage() {
    const form = this.doc.querySelector("#desk-form");
    const request = {
      topic: form.elements.topic.value,
      houseId: form.elements.houseId.value || null,
      format: form.elements.format.value,
      situation: form.elements.situation.value.trim() || null,
      question: form.elements.question.value.trim() || null,
    };
    const details = {
      name: form.elements.name.value,
      email: form.elements.email.value,
      phone: form.elements.phone.value,
    };
    const box = this.doc.querySelector("#desk-result");
    box.replaceChildren();
    const problem = this.desk.problem(request);
    const errors = ConsultStore.detailErrors(details);
    if (problem || Object.keys(errors).length) {
      const list = Format.element("ul", "", "notice");
      for (const text of [problem, ...Object.values(errors)].filter(Boolean)) {
        list.append(Format.element("li", text));
      }
      box.append(list);
      return;
    }
    const done = this.desk.submit(request, details, "this page");
    form.reset();
    box.append(Format.element("p", `Sent. Your reference is ${done.reference}. ${done.summary}`, "sent"));
    this.showInbox();
  }

  /**
   * Show the requests this browser has sent to the desk.
   */
  showInbox() {
    const list = this.doc.querySelector("#desk-inbox-list");
    if (!list) {
      return;
    }
    list.replaceChildren();
    const entries = this.desk.inbox();
    const count = this.doc.querySelector("#desk-inbox-count");
    if (count) {
      count.textContent = String(entries.length);
    }
    if (!entries.length) {
      list.append(Format.element("li", "Nothing yet. Requests you send from this browser show here, exactly as the desk would get them.", "empty"));
      return;
    }
    for (const entry of entries) {
      const item = Format.element("li", "", "inbox-item");
      item.append(Format.element("strong", entry.reference));
      const fields = Format.element("dl");
      const rows = [
        ["Sent", new Date(entry.sentAt).toLocaleString("en-GB", { timeZone: "Asia/Tokyo" }) + " (Japan time)"],
        ["From", entry.from],
        ["About", entry.topic + (entry.houseId ? ` · ${entry.houseId}` : "")],
        ["How", entry.format],
        ["Situation", entry.situation || "not shared"],
        ["Question", entry.question || "none"],
        ["Name", entry.name],
        ["Email", entry.email],
        ["Phone", entry.phone || "not given"],
      ];
      for (const [label, value] of rows) {
        fields.append(Format.element("dt", label), Format.element("dd", value));
      }
      item.append(fields);
      list.append(item);
    }
  }

  /**
   * Open the desk form when the address asks for it, such as
   * #desk?topic=house_viewing&house=KR-18&situation=..., from Engawa's "Open the door".
   * The address carries no personal details.
   *
   * :param hash: The address's fragment.
   */
  applyAddress(hash) {
    const match = /^#desk\?(.*)$/.exec(hash || "");
    if (!match) {
      return;
    }
    const params = new URLSearchParams(match[1]);
    const request = {
      topic: params.get("topic") || "support",
      houseId: params.get("house") || null,
      format: params.get("format") || "online",
      situation: (params.get("situation") || "").slice(0, 200),
      question: (params.get("question") || "").slice(0, 300),
    };
    const filled = this.prepareConsultation(request);
    if (filled.ok) {
      this.doc.querySelector("#desk-from")?.removeAttribute("hidden");
    }
  }
}
