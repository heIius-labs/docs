/**
 * Structured Data (JSON-LD) for our Helius documentation
 *
 * Mintlify does not generate JSON-LD server-side. This script runs client-side
 * and injects schema.org structured data into the <head> based on the current page
 *
 *
 * Schema types used:
 *   - WebSite          → homepage
 *   - Organization     → every page (standalone top-level entity for Knowledge Panel)
 *   - BreadcrumbList   → all pages
 *   - APIReference     → /api-reference/* pages
 *   - TechArticle      → guides, tutorials, how-tos
 *   - FAQPage          → /faqs/* pages (when Q&A pairs are present)
 *   - SoftwareApplication → product overview pages
 *   - WebPage          → everything else
 */
(() => {
  "use strict";

  const BASE_URL = "https://www.helius.dev/docs";

  const ORGANIZATION = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": "https://www.helius.dev/#organization",
    name: "Helius",
    url: "https://www.helius.dev",
    logo: {
      "@type": "ImageObject",
      url: "https://www.helius.dev/Helius-Brandkit/Helius/PNG/Helius-Horizontal-Logo.png",
      width: 562,
      height: 118,
    },
    sameAs: [
      "https://github.com/helius-labs",
      "https://discord.com/invite/6GXdee3gBj",
      "https://x.com/helius",
      "https://www.linkedin.com/company/heliusapi",
    ],
  };

  const DOCUMENTATION_SITE = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": "https://www.helius.dev/docs#website",
    name: "Helius Documentation",
    url: BASE_URL,
  };

  // Human-readable labels for known breadcrumb path segments
  const BREADCRUMB_LABELS = {
    "api-reference": "API Reference",
    rpc: "RPC",
    http: "HTTP Methods",
    websocket: "WebSocket",
    das: "DAS",
    "zk-compression": "ZK Compression",
    laserstream: "LaserStream",
    grpc: "gRPC",
    sender: "Sender",
    webhooks: "Webhooks",
    "enhanced-transactions": "Enhanced Transactions API",
    "enhanced-websockets": "Enhanced WebSockets",
    "wallet-api": "Wallet API",
    "priority-fee": "Priority Fee",
    "sending-transactions": "Sending Transactions",
    "data-streaming": "Data Streaming",
    "dedicated-nodes": "Dedicated Nodes",
    billing: "Billing",
    faqs: "FAQs",
    agents: "Agents",
    mcp: "MCP",
    guides: "Guides",
    nfts: "NFTs",
    orb: "Orb",
    support: "Support",
    staking: "Staking",
    airship: "AirShip",
    gatekeeper: "Gatekeeper",
    "token-metadata": "Token Metadata API",
    mint: "Mint API",
    "shred-delivery": "Shred Delivery",
    skills: "Skills",
    zh: "中文",
  };

  // Product overview pages that should use Product schema
  // TODO: replace PRODUCT_IMAGE with per-product card images once available
  const PRODUCT_IMAGE = "https://www.helius.dev/docs/images/hero-dark.png";
  const PRODUCT_OVERVIEWS = {
    "/rpc/overview": {
      name: "Helius RPC",
      category: "Solana RPC Infrastructure",
      description: "High-performance Solana RPCs",
      image: PRODUCT_IMAGE,
    },
    "/laserstream": {
      name: "Helius LaserStream",
      category: "Solana Data Streaming",
      description:
        "Ultra-low latency gRPC data streaming for Solana with historical replay",
      image: PRODUCT_IMAGE,
    },
    "/das-api": {
      name: "Helius DAS API",
      category: "Solana API",
      description:
        "Unified API for querying Solana digital assets — NFTs, tokens, and compressed assets",
      image: PRODUCT_IMAGE,
    },
    "/webhooks": {
      name: "Helius Webhooks",
      category: "Solana Event Notification Service",
      description:
        "Real-time HTTP POST notifications for Solana events",
      image: PRODUCT_IMAGE,
    },
    "/enhanced-websockets": {
      name: "Helius Enhanced WebSockets",
      category: "Solana Data Streaming",
      description:
        "Advanced WebSocket APIs with powerful filtering and transaction parsing",
      image: PRODUCT_IMAGE,
    },
    "/sending-transactions/sender": {
      name: "Helius Sender",
      category: "Solana Transaction Service",
      description:
        "Ultra-low latency transaction sending via staked connections and Jito",
      image: PRODUCT_IMAGE,
    },
    "/dedicated-nodes": {
      name: "Helius Dedicated Nodes",
      category: "Solana Infrastructure",
      description:
        "Private Solana nodes with no rate limits and full Yellowstone gRPC support",
      image: PRODUCT_IMAGE,
    },
    "/priority-fee-api": {
      name: "Helius Priority Fee API",
      category: "Solana API",
      description:
        "Smart priority fee estimation based on real-time Solana network conditions",
      image: PRODUCT_IMAGE,
    },
    "/wallet-api/overview": {
      name: "Helius Wallet API",
      category: "Solana API",
      description:
        "REST endpoints for querying Solana wallet balances, history, identities, funding, and transfers",
      image: PRODUCT_IMAGE,
    },
    "/gatekeeper/overview": {
      name: "Helius Gatekeeper",
      category: "Solana Edge Gateway",
      description:
        "Low-latency edge gateway for Solana infrastructure with intelligent routing",
      image: PRODUCT_IMAGE,
    },
  };

  // ── Helpers ──────────────────────────────────────────────────────────

  /** Strip /docs prefix, optional /zh/ lang prefix, and trailing slash */
  const getPagePath = () => {
    var path = window.location.pathname
      .replace(/^\/docs\/?/, "/")
      .replace(/\/$/, "");
    return path || "/";
  };

  /** Detect language from URL path */
  const getLanguage = () => {
    var path = window.location.pathname.replace(/^\/docs\/?/, "/");
    return path.indexOf("/zh/") === 0 || path === "/zh" ? "zh" : "en";
  };

  /** Get the path without the language prefix (for page-type detection) */
  const getNormalizedPath = () => {
    var path = getPagePath();
    return path.replace(/^\/zh\/?/, "/") || "/";
  };

  /** Read the page <title> text */
  const getPageTitle = () => {
    var el = document.querySelector("title");
    var raw = el ? el.textContent : "";
    return raw.split("|")[0].trim() || "Helius Docs";
  };

  /** Read published/modified dates from Open Graph meta tags injected by Mintlify */
  const getPageDates = () => {
    var published = document.querySelector('meta[property="article:published_time"]');
    var modified = document.querySelector('meta[property="article:modified_time"]');
    if (!published) published = document.querySelector('meta[property="og:updated_time"]');
    return {
      datePublished: published ? published.getAttribute("content") || "" : "",
      dateModified: modified ? modified.getAttribute("content") || "" : "",
    };
  };

  /** Read the meta description */
  const getMetaDescription = () => {
    var el = document.querySelector('meta[name="description"]');
    return el ? el.getAttribute("content") || "" : "";
  };

  /** Build the canonical URL for the current page */
  const getCanonicalUrl = () => {
    var path = getPagePath();
    if (path === "/") return BASE_URL;
    return BASE_URL + path;
  };

  /** Get a human-readable breadcrumb label for a path segment */
  const getBreadcrumbLabel = (segment) => {
    if (BREADCRUMB_LABELS[segment]) return BREADCRUMB_LABELS[segment];
    // Fallback: capitalize first letter and replace hyphens with spaces
    return segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, " ");
  };

  /** Inject a JSON-LD script element into the <head> with a marker attribute */
  const injectJsonLd = (data) => {
    var script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute("data-helius-sd", "");
    script.textContent = JSON.stringify(data);
    document.head.appendChild(script);
  };

  /** Remove all previously injected JSON-LD elements */
  const cleanup = () => {
    var scripts = document.querySelectorAll(
      'script[type="application/ld+json"][data-helius-sd]'
    );

    for (var i = 0; i < scripts.length; i++) {
      scripts[i].remove();
    }
  };

  // ── Breadcrumbs ──────────────────────────────────────────────────────

  const buildBreadcrumbList = () => {
    var path = getPagePath();
    var items = [
      {
        "@type": "ListItem",
        position: 1,
        name: "Helius Docs",
        item: BASE_URL,
      },
    ];

    if (path === "/") return null;

    var segments = path.split("/").filter(Boolean);
    var cumulative = "";

    for (var i = 0; i < segments.length; i++) {
      cumulative += "/" + segments[i];
      items.push({
        "@type": "ListItem",
        position: i + 2,
        name:
          i === segments.length - 1
            ? getPageTitle()
            : getBreadcrumbLabel(segments[i]),
        item: BASE_URL + cumulative,
      });
    }

    return {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: items,
    };
  };

  // ── Page-type detection (operates on normalized path, without /zh/) ──

  const isHomepage = (path) => path === "/" || path === "/index";

  const isApiReference = (path) => path.indexOf("/api-reference") === 0;

  const isProductOverview = (path) => PRODUCT_OVERVIEWS.hasOwnProperty(path);

  const GUIDE_PREFIXES = [
    "/rpc/",
    "/laserstream/",
    "/gatekeeper/",
    "/grpc/",
    "/sending-transactions/",
    "/das/",
    "/enhanced-transactions/",
    "/enhanced-websockets/",
    "/dedicated-nodes/",
    "/webhooks/",
    "/data-streaming/",
    "/priority-fee/",
    "/wallet-api/",
    "/nfts/",
    "/zk-compression/",
    "/staking/",
    "/shred-delivery/",
    "/agents/",
  ];

  const GUIDE_EXACT = ["/grpc", "/agents", "/quickstart", "/getting-data", "/data-streaming"];

  const isGuide = (path) =>
    GUIDE_EXACT.indexOf(path) !== -1 ||
    GUIDE_PREFIXES.some(function (prefix) {
      return path.indexOf(prefix) === 0;
    });

  const isFaqPage = (path) => path.indexOf("/faqs") === 0;

  // ── Determine the programmingModel for API reference pages ───────────

  const getProgrammingModel = (path) => {
    if (path.indexOf("/rpc/websocket") !== -1) return "WebSocket JSON-RPC";
    if (path.indexOf("/rpc/http") !== -1) return "HTTP JSON-RPC";
    if (path.indexOf("/laserstream") !== -1) return "gRPC";
    if (path.indexOf("/enhanced-websockets") !== -1) return "WebSocket";
    if (path.indexOf("/webhooks") !== -1) return "REST (Webhooks)";
    if (path.indexOf("/wallet-api") !== -1) return "REST";
    if (path.indexOf("/sender") !== -1) return "HTTP JSON-RPC";
    if (path.indexOf("/das") !== -1) return "HTTP JSON-RPC";
    if (path.indexOf("/priority-fee") !== -1) return "HTTP JSON-RPC";
    if (path.indexOf("/enhanced-transactions") !== -1) return "HTTP JSON-RPC";
    if (path.indexOf("/zk-compression") !== -1) return "HTTP JSON-RPC";
    return "HTTP JSON-RPC";
  };

  // ── Schema builders ──────────────────────────────────────────────────

  const buildWebSiteSchema = () => ({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": "https://www.helius.dev/docs#website",
    name: "Helius Documentation",
    url: BASE_URL,
    description:
      "Developer documentation for Helius — the leading Solana RPC and infrastructure platform",
    publisher: { "@id": "https://www.helius.dev/#organization" },
  });

  const buildApiReferenceSchema = (normalizedPath) => {
    var lang = getLanguage();
    var desc = getMetaDescription();
    var dates = getPageDates();
    var schema = {
      "@context": "https://schema.org",
      "@type": "APIReference",
      headline: getPageTitle(),
      url: getCanonicalUrl(),
      mainEntityOfPage: { "@type": "WebPage", "@id": getCanonicalUrl() },
      isPartOf: { "@id": "https://www.helius.dev/docs#website" },
      publisher: { "@id": "https://www.helius.dev/#organization" },
      targetPlatform: "Solana",
      programmingModel: getProgrammingModel(normalizedPath),
      inLanguage: lang,
    };
    if (desc) schema.description = desc;
    if (dates.datePublished) schema.datePublished = dates.datePublished;
    if (dates.dateModified) schema.dateModified = dates.dateModified;

    return schema;
  };

  const buildTechArticleSchema = () => {
    var lang = getLanguage();
    var desc = getMetaDescription();
    var dates = getPageDates();
    var schema = {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: getPageTitle(),
      url: getCanonicalUrl(),
      mainEntityOfPage: { "@type": "WebPage", "@id": getCanonicalUrl() },
      isPartOf: { "@id": "https://www.helius.dev/docs#website" },
      publisher: { "@id": "https://www.helius.dev/#organization" },
      inLanguage: lang,
    };
    if (desc) schema.description = desc;
    if (dates.datePublished) schema.datePublished = dates.datePublished;
    if (dates.dateModified) schema.dateModified = dates.dateModified;

    return schema;
  };

  const buildFaqSchema = () => {
    var questions = [];

    // Extract Q&A from <details>/<summary> elements (Mintlify Accordions)
    var details = document.querySelectorAll("details");
    for (var i = 0; i < details.length; i++) {
      var summary = details[i].querySelector("summary");
      if (!summary) continue;

      var clone = details[i].cloneNode(true);
      var summaryClone = clone.querySelector("summary");
      if (summaryClone) summaryClone.remove();

      var answerText = (clone.textContent || "").trim();
      if (answerText) {
        questions.push({
          "@type": "Question",
          name: summary.textContent.trim(),
          acceptedAnswer: {
            "@type": "Answer",
            text: answerText,
          },
        });
      }
    }

    if (questions.length === 0) return null;

    var desc = getMetaDescription();
    var schema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      name: getPageTitle(),
      url: getCanonicalUrl(),
      isPartOf: { "@id": "https://www.helius.dev/docs#website" },
      mainEntity: questions,
      inLanguage: getLanguage(),
    };
    if (desc) schema.description = desc;

    return schema;
  };

  const buildProductSchema = (normalizedPath) => {
    var product = PRODUCT_OVERVIEWS[normalizedPath];
    var desc = product.description || getMetaDescription();
    var schema = {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: product.name,
      url: getCanonicalUrl(),
      image: product.image,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Solana",
      description: desc,
      author: { "@id": "https://www.helius.dev/#organization" },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        description: "Free tier available",
        url: BASE_URL + "/billing/plans",
      },
    };

    return schema;
  };

  const buildWebPageSchema = () => {
    var lang = getLanguage();
    var desc = getMetaDescription();
    var schema = {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: getPageTitle(),
      url: getCanonicalUrl(),
      isPartOf: { "@id": "https://www.helius.dev/docs#website" },
      publisher: { "@id": "https://www.helius.dev/#organization" },
      inLanguage: lang,
    };
    if (desc) schema.description = desc;
    return schema;
  };

  // ── Main ─────────────────────────────────────────────────────────────

  const run = () => {
    cleanup();

    var normalizedPath = getNormalizedPath();

    // 1. Standalone entity blocks (all pages) — injected so Google can resolve
    //    @id references in nested publisher/isPartOf fields across all pages
    injectJsonLd(ORGANIZATION);
    injectJsonLd(DOCUMENTATION_SITE);

    // 2. Breadcrumbs (all pages except homepage)
    var breadcrumbs = buildBreadcrumbList();
    if (breadcrumbs) injectJsonLd(breadcrumbs);

    // 3. Page-specific schema
    if (isHomepage(normalizedPath)) {
      injectJsonLd(buildWebSiteSchema());
    } else if (isApiReference(normalizedPath)) {
      injectJsonLd(buildApiReferenceSchema(normalizedPath));
    } else if (isFaqPage(normalizedPath)) {
      var faqSchema = buildFaqSchema();
      if (faqSchema) {
        injectJsonLd(faqSchema);
      } else {
        // On SPA navigation the <title> changes before accordion content renders.
        // Fall back to WebPage immediately, then retry once content has settled.
        setTimeout(function () {
          var retrySchema = buildFaqSchema();
          if (retrySchema) {
            cleanup();
            injectJsonLd(ORGANIZATION);
            injectJsonLd(DOCUMENTATION_SITE);
            var breadcrumbs = buildBreadcrumbList();
            if (breadcrumbs) injectJsonLd(breadcrumbs);
            injectJsonLd(retrySchema);
          }
        }, 800);
        injectJsonLd(buildWebPageSchema());
      }
    } else if (isProductOverview(normalizedPath)) {
      injectJsonLd(buildProductSchema(normalizedPath));
    } else if (isGuide(normalizedPath)) {
      injectJsonLd(buildTechArticleSchema());
    } else {
      injectJsonLd(buildWebPageSchema());
    }
  };

  // ── Lifecycle ────────────────────────────────────────────────────────

  // SPA navigation: re-run when Mintlify updates the <title> on route change
  const setupObserver = () => {
    var debounceTimer;
    const scheduleRun = () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(run, 150);
    };

    // Watch <head> for <title> element being replaced (Next.js replaces the
    // entire element on route change rather than mutating its text in place)
    new MutationObserver((mutations) => {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          if (added[j].nodeName === "TITLE") {
            scheduleRun();
            return;
          }
        }
      }
    }).observe(document.head, { childList: true });

    // Also watch the current title element for in-place text changes
    var titleEl = document.querySelector("title");
    if (titleEl) {
      new MutationObserver(scheduleRun).observe(titleEl, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      run();
      setupObserver();
    });
  } else {
    run();
    setupObserver();
  }
})();
