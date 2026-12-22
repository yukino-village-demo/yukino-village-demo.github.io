// Starts the town page and keeps it as App.page, for site.js and site-actions.js.
import { TownPage } from "./town-page.js";

/**
 * Holds the one page object the page script, the assistant and its actions share.
 */
export class App {
  static page = null;

  /**
   * Create and start the page once.
   *
   * :return: The page.
   */
  static start() {
    if (!App.page) {
      App.page = new TownPage(document);
      App.page.start();
    }
    return App.page;
  }
}

if (typeof document !== "undefined") {
  App.start();
}
