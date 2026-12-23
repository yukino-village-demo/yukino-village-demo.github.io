// Searches a town's vacant houses (akiya bank) with the town's own support rules.
//
// Like SupportRules, it reads only the town's published data and the criteria it is
// given, and takes no personal details.
import { SupportRules } from "./support-rules.js";

/**
 * Finds the houses that fit a household's budget and needs, with what each would cost
 * after the town's support.
 */
export class HouseSearch {
  /**
   * The needs a search can ask for: features of the house, or "outside_hazard_zones".
   */
  static NEEDS = [
    "garden",
    "field",
    "parking",
    "garage",
    "engawa",
    "storehouse",
    "sea_view",
    "snow_melting_roof",
    "outside_hazard_zones",
  ];

  /**
   * Readable words for each need and feature.
   */
  static NEED_WORDS = {
    garden: "a garden",
    field: "a vegetable field",
    parking: "parking",
    garage: "a garage",
    engawa: "an engawa veranda",
    storehouse: "a storehouse (kura)",
    sea_view: "a sea view",
    snow_melting_roof: "a snow-melting roof",
    outside_hazard_zones: "outside hazard zones",
  };

  /**
   * Readable words for each hazard zone.
   */
  static HAZARD_WORDS = {
    tsunami_flood: "tsunami flood zone",
    landslide_warning: "landslide warning zone",
  };

  /**
   * :param town: The town's published data (TOWN from town-data.js).
   */
  constructor(town) {
    this.town = town;
    this.rules = new SupportRules(town);
  }

  /**
   * List the house ids, for an action's input schema.
   *
   * :return: The ids, in the listing's order.
   */
  ids() {
    return this.town.houses.map((house) => house.id);
  }

  /**
   * Find the houses that fit the criteria.
   *
   * :param criteria: maxTotalYen, maxSchoolKm, minRooms, needs, includeUnderNegotiation
   *   and household (the household's facts, for the support), each optional.
   * :return: The matching houses, cheapest to the household first, and the nearest
   *   misses with what each misses.
   */
  find(criteria = {}) {
    const facts = SupportRules.derive(criteria.household || {});
    const matches = [];
    const nearMisses = [];
    for (const house of this.town.houses) {
      const entry = this.describe(house, facts);
      const misses = this.missesFor(house, criteria, entry);
      if (misses.length) {
        nearMisses.push({ ...entry, misses: misses });
      } else {
        matches.push(entry);
      }
    }
    const byCost = (a, b) => a.youWouldPayYen - b.youWouldPayYen || a.totalYen - b.totalYen;
    matches.sort(byCost);
    nearMisses.sort((a, b) => a.misses.length - b.misses.length || byCost(a, b));
    return {
      ok: true,
      town: this.town.name,
      housesListed: this.town.houses.length,
      matches: matches,
      nearMisses: nearMisses.slice(0, 3),
      supportIncluded: criteria.household
        ? "youWouldPayYen takes off the household support and the house support the household likely qualifies for."
        : "No household facts were given, so youWouldPayYen takes off only the house support.",
      note: "Fictional demo town. Prices, repair estimates and support are made up for the demo.",
    };
  }

  /**
   * Describe one house with its cost after support.
   *
   * :param house: The house from the town's data.
   * :param facts: The derived household facts.
   * :return: The house's facts, its cost, its support and what is left to pay.
   */
  describe(house, facts) {
    const cost = this.rules.costFor(facts, house);
    return {
      id: house.id,
      costLine: SupportRules.costLine(house, cost),
      title: house.title,
      titleJa: house.titleJa,
      built: house.built,
      layout: house.layout,
      rooms: house.rooms,
      floorM2: house.floorM2,
      landM2: house.landM2,
      priceYen: house.priceYen,
      repairsYen: house.repairsYen,
      repairsNote: house.repairsNote,
      totalYen: cost.totalYen,
      houseSupportYen: cost.houseSupportYen,
      householdSupportYen: cost.householdSupportYen,
      youWouldPayYen: cost.youWouldPayYen,
      supportLeftOverYen: cost.supportLeftOverYen,
      schoolKm: house.schoolKm,
      schoolNote: house.schoolNote || null,
      stationKm: house.stationKm,
      clinicKm: house.clinicKm,
      features: house.features.map((feature) => HouseSearch.NEED_WORDS[feature] || feature),
      hazards: house.hazards.map((zone) => HouseSearch.HAZARD_WORDS[zone] || zone),
      hazardNote: house.hazardNote || null,
      status: house.status === "available" ? "available" : "under negotiation",
    };
  }

  /**
   * Write an amount of yen with thousands separators, for the reasons.
   *
   * :param amount: The amount in yen.
   * :return: Such as "8,300,000 yen".
   */
  static yen(amount) {
    return `${Math.round(amount).toLocaleString("en-US")} yen`;
  }

  /**
   * Say what a house misses from the criteria.
   *
   * :param house: The house from the town's data.
   * :param criteria: The search criteria.
   * :param entry: The house described with its cost.
   * :return: A plain reason for each miss, empty when the house fits.
   */
  missesFor(house, criteria, entry) {
    const misses = [];
    if (house.status !== "available" && !criteria.includeUnderNegotiation) {
      misses.push("Another buyer is already negotiating");
    }
    if (Number.isFinite(criteria.maxTotalYen) && entry.totalYen > criteria.maxTotalYen) {
      misses.push(`Price and repairs come to ${HouseSearch.yen(entry.totalYen)}, over the budget of ${HouseSearch.yen(criteria.maxTotalYen)}`);
    }
    if (Number.isFinite(criteria.maxSchoolKm) && house.schoolKm > criteria.maxSchoolKm) {
      misses.push(`The elementary school is ${house.schoolKm} km away${house.schoolNote ? ` (${house.schoolNote})` : ""}`);
    }
    if (Number.isFinite(criteria.minRooms) && house.rooms < criteria.minRooms) {
      misses.push(`${house.rooms} rooms, fewer than ${criteria.minRooms}`);
    }
    for (const need of criteria.needs || []) {
      if (need === "outside_hazard_zones") {
        if (house.hazards.length) {
          misses.push(`In a ${entry.hazards.join(" and ")}`);
        }
      } else if (!house.features.includes(need)) {
        misses.push(`No ${HouseSearch.NEED_WORDS[need] ? HouseSearch.NEED_WORDS[need].replace(/^an? /, "") : need}`);
      }
    }
    return misses;
  }
}
