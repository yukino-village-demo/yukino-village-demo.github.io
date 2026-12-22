// The town's guide as its assistant reads it: the town, its support rules in plain words,
// daily life, the desk and links to the page. Built from town-data.js only, so the page and
// the bridge frame (which has no page) read the same facts.
import { HouseSearch } from "./house-search.js";
import { ConsultStore } from "./consult-store.js";

/**
 * Reads the town's published facts for the assistant.
 */
export class TownGuide {
  /**
   * Describe the town, its rules, life and desk, with links to the page's sections.
   *
   * :param town: The town's published data (TOWN from town-data.js).
   * :param pageUrl: The address of the town's page, for links.
   * :return: The guide as plain JSON data.
   */
  static read(town, pageUrl) {
    const link = (hash) => new URL(hash, pageUrl).href;
    return {
      town: town.name,
      townJa: town.nameJa,
      kind: town.kind,
      fictional: "This is a fictional demo town. Its houses, rules and amounts are made up.",
      population: town.population,
      fromTokyo: town.fromTokyo,
      today: TownGuide.today(),
      pageUrl: link("./"),
      links: {
        houses: link("#houses"),
        support: link("#support"),
        estimate: link("#estimate"),
        life: link("#life"),
        desk: link("#desk"),
        rulesAsCode: link("js/town-data.js"),
      },
      supportPrograms: town.programs.map((program) => ({
        id: program.id,
        name: program.name,
        nameJa: program.nameJa,
        forWhat: program.scope === "house" ? "a house from this akiya bank" : "the household",
        summary: program.summary,
        conditions: program.conditions.map((condition) => condition.text),
        obligations: program.obligations,
        when: program.when,
      })),
      otherBenefits: town.benefits,
      life: town.life.map((entry) => ({ topic: entry.title, text: entry.text })),
      houses: {
        listed: town.houses.length,
        available: town.houses.filter((house) => house.status === "available").length,
        ids: town.houses.map((house) => house.id),
        features: HouseSearch.NEEDS,
      },
      desk: {
        name: town.desk.name,
        where: town.desk.where,
        hours: town.desk.hours,
        formats: town.desk.formats.map((format) => ConsultStore.FORMATS[format]),
        languages: town.desk.languages,
        replyDays: town.desk.replyDays,
        topics: Object.values(ConsultStore.TOPICS),
      },
      cannot: "This site cannot sell or reserve a house, take payment, apply for a grant for you, or arrange a moving company. Grants are applied for at the town hall after moving in.",
    };
  }

  /**
   * Today's date in Japan, as YYYY-MM-DD.
   *
   * :return: The date.
   */
  static today() {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    return parts;
  }
}
