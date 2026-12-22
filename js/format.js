// Words and numbers as the pages show them. Shared by Engawa and the town sites.

/**
 * Formats amounts of yen, distances and statuses for people.
 */
export class Format {
  /**
   * A short amount, such as "¥2.4M" or "¥600K".
   *
   * :param yen: The amount in yen.
   * :return: The short text.
   */
  static yenShort(yen) {
    const sign = yen < 0 ? "−" : "";
    const value = Math.abs(yen);
    if (value >= 1000000) {
      const millions = value / 1000000;
      const text = millions >= 10 ? millions.toFixed(1) : millions.toFixed(2);
      return `${sign}¥${text.replace(/\.?0+$/, "")}M`;
    }
    if (value >= 1000) {
      return `${sign}¥${Math.round(value / 1000)}K`;
    }
    return `${sign}¥${value}`;
  }

  /**
   * A full amount, such as "¥2,400,000".
   *
   * :param yen: The amount in yen.
   * :return: The full text.
   */
  static yenFull(yen) {
    const sign = yen < 0 ? "−" : "";
    return `${sign}¥${Math.abs(Math.round(yen)).toLocaleString("en-US")}`;
  }

  /**
   * The amount as Japanese readers say it, such as "240万円".
   *
   * :param yen: The amount in yen.
   * :return: The text in man-yen.
   */
  static yenMan(yen) {
    const man = Math.round(yen / 10000);
    return `${man.toLocaleString("ja-JP")}万円`;
  }

  /**
   * A distance, such as "1.2 km".
   *
   * :param km: The distance in kilometres.
   * :return: The text.
   */
  static km(km) {
    return `${Number(km).toLocaleString("en-US", { maximumFractionDigits: 1 })} km`;
  }

  /**
   * The words for a program's status.
   *
   * :param status: qualifies, might_qualify or does_not_qualify.
   * :return: The words.
   */
  static status(status) {
    return {
      qualifies: "You qualify",
      might_qualify: "You might qualify",
      does_not_qualify: "Not this time",
    }[status] || status;
  }

  /**
   * Make an element with text and an optional class, without parsing HTML.
   *
   * :param tag: The tag name.
   * :param text: The text, or "" for none.
   * :param className: The class, or "" for none.
   * :return: The element.
   */
  static element(tag, text = "", className = "") {
    const element = document.createElement(tag);
    if (text) {
      element.textContent = text;
    }
    if (className) {
      element.className = className;
    }
    return element;
  }
}
