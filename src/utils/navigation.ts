import { isSafariBrowser, shouldUseDocumentScrollMode } from "../ui/browser";

export type AppPage = "home" | "foods" | "beverages" | "our-story";

export const pageFromSearch = (search: string): AppPage => {
  const page = new URLSearchParams(search).get("page");
  // Old shared links used ?page=diner-bites.
  if (page === "diner-bites") return "foods";
  return page === "foods" || page === "beverages" || page === "our-story"
    ? page
    : "home";
};

export const pageHref = (page: AppPage, anchor = "") => {
  const url = new URL(window.location.href);
  if (page !== "home") url.searchParams.set("page", page);
  else url.searchParams.delete("page");
  url.hash = anchor;
  return url.href;
};

export const clickScrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";

export const isDocumentScrollModeEnabled = () =>
  shouldUseDocumentScrollMode(
    window.location.search,
    isSafariBrowser(),
    navigator.maxTouchPoints > 0 || "ontouchstart" in window,
  );

export const scrollToPageAnchor = (animate = false) => {
  const anchor = window.location.hash.slice(1);
  const behavior = animate ? clickScrollBehavior() : "instant";
  // Menu and story pages always open at their top; their hashes only preselect a view or category.
  if (!anchor || anchor === "home" || anchor === "top" || pageFromSearch(window.location.search) !== "home") {
    window.scrollTo({ top: 0, left: 0, behavior });
  } else {
    document.getElementById(anchor)?.scrollIntoView({ behavior });
  }
};
