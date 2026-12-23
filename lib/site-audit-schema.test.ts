import { describe, expect, it } from "vitest";
import { auditSchemaTypes, extractJsonLdTypes } from "@/lib/site-audit-schema";

describe("extractJsonLdTypes", () => {
  it("reads string and array @type values", () => {
    const html = `
<script type="application/ld+json">
{"@type":"Organization","name":"Acme"}
</script>
<script type="application/ld+json">
{"@type":["WebPage","FAQPage"]}
</script>
`;
    expect(extractJsonLdTypes(html)).toEqual([
      "FAQPage",
      "Organization",
      "WebPage",
    ]);
  });

  it("walks @graph and nested objects", () => {
    const html = `
<script type="application/ld+json">
{
  "@graph": [
    {"@type":"WebSite","name":"Acme"},
    {"@type":"https://schema.org/BreadcrumbList"}
  ]
}
</script>
`;
    expect(extractJsonLdTypes(html)).toEqual(["BreadcrumbList", "WebSite"]);
  });

  it("ignores invalid JSON-LD blocks", () => {
    const html = `
<script type="application/ld+json">{not-json}</script>
<script type="application/ld+json">{"@type":"Product"}</script>
`;
    expect(extractJsonLdTypes(html)).toEqual(["Product"]);
  });
});

describe("auditSchemaTypes", () => {
  it("reports missing priority schemas", () => {
    const result = auditSchemaTypes(["WebPage", "Article"], {
      includeFaq: true,
    });
    expect(result.schemaTypes).toEqual(["WebPage", "Article"]);
    expect(result.missingPrioritySchemas).toEqual([
      "Organization",
      "WebSite",
      "FAQPage",
    ]);
  });

  it("skips FAQPage when includeFaq is false", () => {
    const result = auditSchemaTypes(["Organization", "WebSite"], {
      includeFaq: false,
    });
    expect(result.missingPrioritySchemas).toEqual([]);
  });

  it("filters to tracked schema types only", () => {
    const result = auditSchemaTypes(["Organization", "LocalBusiness"]);
    expect(result.schemaTypes).toEqual(["Organization"]);
  });
});
