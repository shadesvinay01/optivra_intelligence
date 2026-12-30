from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.entities import Business, BusinessWebsite, ResearchEvidence, ResearchReport, User
from app.services.llm_provider import generate_text, parse_json_safely


class BusinessIntelligenceAgent:
    """Agent 3: Produces structured, evidence-classified research reports."""

    def _build_evidence(self, business: Business, site: Optional[BusinessWebsite]) -> List[Dict[str, Any]]:
        evidence: List[Dict[str, Any]] = []
        if not site or not site.url:
            evidence.append(
                {
                    "category": "website",
                    "claim": "No official website URL is currently recorded in the business profile.",
                    "classification": "unknown",
                    "evidence_snippet": "Record has empty website_url field; this does not prove the business lacks a website.",
                    "source_url": business.source_url or "",
                    "confidence": 40,
                }
            )
            return evidence

        if site.crawl_status in ("blocked", "failed"):
            evidence.append(
                {
                    "category": "website_access",
                    "claim": f"Website could not be inspected automatically ({site.crawl_error or site.crawl_status}).",
                    "classification": "unknown",
                    "evidence_snippet": site.crawl_error[:240],
                    "source_url": site.url,
                    "confidence": 100,
                }
            )
            return evidence

        if site.is_https is True:
            evidence.append(
                {
                    "category": "security",
                    "claim": "Website serves over HTTPS.",
                    "classification": "verified_observation",
                    "evidence_snippet": f"Final URL scheme observed: {site.url}",
                    "source_url": site.url,
                    "confidence": 98,
                }
            )
        elif site.is_https is False:
            evidence.append(
                {
                    "category": "security",
                    "claim": "Website loaded over unencrypted HTTP rather than HTTPS.",
                    "classification": "verified_observation",
                    "evidence_snippet": f"Final URL observed: {site.url}",
                    "source_url": site.url,
                    "confidence": 98,
                }
            )

        if site.has_viewport_meta is True:
            evidence.append(
                {
                    "category": "mobile_usability",
                    "claim": "HTML includes a responsive viewport meta tag.",
                    "classification": "verified_observation",
                    "evidence_snippet": "<meta name='viewport'> present in homepage HTML.",
                    "source_url": site.url,
                    "confidence": 90,
                }
            )
        elif site.has_viewport_meta is False:
            evidence.append(
                {
                    "category": "mobile_usability",
                    "claim": "No viewport meta tag detected on the homepage, which often impacts mobile layout.",
                    "classification": "verified_observation",
                    "evidence_snippet": "Homepage HTML did not contain <meta name='viewport'>.",
                    "source_url": site.url,
                    "confidence": 85,
                }
            )

        if site.load_time_ms is not None:
            perf_note = "fast" if site.load_time_ms < 1200 else "moderate" if site.load_time_ms < 2800 else "slow"
            evidence.append(
                {
                    "category": "performance",
                    "claim": f"Server HTML response measured at {site.load_time_ms} ms ({perf_note} initial response signal).",
                    "classification": "verified_observation",
                    "evidence_snippet": f"HTTP {site.http_status} received in {site.load_time_ms} ms.",
                    "source_url": site.url,
                    "confidence": 88,
                }
            )

        if site.tech_signals:
            evidence.append(
                {
                    "category": "technology",
                    "claim": f"Detected public technology signals: {', '.join(site.tech_signals)}.",
                    "classification": "verified_observation",
                    "evidence_snippet": f"HTML markers matched across {site.page_count_crawled} inspected page(s).",
                    "source_url": site.url,
                    "confidence": 85,
                }
            )

        caps = site.capabilities or {}
        for key, label in [
            ("online_ordering", "Online ordering flow"),
            ("online_booking", "Online booking / appointment flow"),
            ("contact_form", "Website enquiry form"),
            ("whatsapp_link", "Direct WhatsApp link or widget"),
            ("live_chat", "Live chat widget"),
            ("pricing_page", "Public pricing / tariff page"),
        ]:
            val = caps.get(key, "unknown")
            if val == "detected":
                evidence.append(
                    {
                        "category": key,
                        "claim": f"{label} was detected on inspected public pages.",
                        "classification": "verified_observation",
                        "evidence_snippet": f"Matching keyword/element observed across {site.page_count_crawled} page(s).",
                        "source_url": site.url,
                        "confidence": 82,
                    }
                )
            else:
                evidence.append(
                    {
                        "category": key,
                        "claim": f"{label} was not observed on inspected pages (status: unknown / verify manually).",
                        "classification": "unknown",
                        "evidence_snippet": "Crawler did not confirm absence across non-inspected or JS-rendered pages.",
                        "source_url": site.url,
                        "confidence": 35,
                    }
                )

        return evidence

    def _compute_quality_score(self, site: Optional[BusinessWebsite]) -> Optional[int]:
        if not site or site.crawl_status not in ("success", "partial") or site.http_status is None:
            return None
        score = 50
        if site.is_https:
            score += 15
        else:
            score -= 15
        if site.has_viewport_meta:
            score += 12
        else:
            score -= 10
        if site.load_time_ms is not None:
            if site.load_time_ms < 1200:
                score += 10
            elif site.load_time_ms > 3000:
                score -= 10
        caps = site.capabilities or {}
        if caps.get("contact_form") == "detected":
            score += 6
        if caps.get("online_booking") == "detected" or caps.get("online_ordering") == "detected":
            score += 7
        if site.meta_description:
            score += 5
        return max(10, min(100, score))

    def run(
        self,
        db: Session,
        business: Business,
        site: Optional[BusinessWebsite],
        actor: Optional[User] = None,
        force_provider: Optional[str] = None,
    ) -> ResearchReport:
        evidence_dicts = self._build_evidence(business, site)
        quality_score = self._compute_quality_score(site)
        caps = (site.capabilities or {}) if site else {}

        # Deterministic baseline facts (never fabricating unseen problems)
        pages_context = ""
        if site and site.pages_snapshot:
            pages_context = "\n".join(
                f"- [{p.get('page_type')}] {p.get('url')} | Title: {p.get('title')} | Headings: {', '.join(p.get('headings', [])[:4])} | Excerpt: {str(p.get('excerpt', ''))[:320]}"
                for p in site.pages_snapshot[:5]
            )

        overview = business.description or f"{business.name} operates in {business.industry or 'local services'} in {business.city}, {business.country}."
        if site and site.meta_description:
            overview = f"{business.name} — {site.meta_description}"

        challenges: List[str] = []
        improvements: List[str] = []
        automation_ops: List[str] = []

        if not site or not site.url:
            improvements.append("Verify whether an official website exists; if not, assess demand for a mobile-first site and enquiry funnel.")
            automation_ops.append("WhatsApp enquiry auto-reply & structured lead capture (hypothesis to verify on discovery call).")
        elif site.crawl_status in ("success", "partial"):
            if site.is_https is False:
                challenges.append("Observed site served over HTTP rather than HTTPS.")
                improvements.append("Enable TLS/HTTPS to improve visitor trust and search ranking.")
            if site.has_viewport_meta is False:
                challenges.append("No responsive viewport meta tag detected on the homepage.")
                improvements.append("Upgrade mobile responsiveness for smartphone visitors.")
            if site.load_time_ms and site.load_time_ms > 2800:
                challenges.append(f"Initial HTML response took {site.load_time_ms} ms.")
                improvements.append("Optimize hosting, caching, and asset delivery for faster page loads.")
            if caps.get("online_booking") != "detected" and any(k in (business.industry + " " + business.category).lower() for k in ["clinic", "dental", "hotel", "hospital", "salon"]):
                automation_ops.append("Evaluate online appointment/booking workflow paired with WhatsApp confirmation reminders (verify current process first).")
            if caps.get("whatsapp_link") != "detected":
                automation_ops.append("Add structured WhatsApp enquiry capture linked to CRM follow-up (hypothesis).")
            if caps.get("contact_form") == "detected":
                automation_ops.append("Automate enquiry form routing to email/WhatsApp and CRM follow-up tracking.")

        # Optional real LLM synthesis via Ollama or OpenAI
        provider_used = "rule_engine"
        model_used = ""
        ai_prompt = (
            "You are a disciplined B2B digital transformation consultant at Optivra (https://optivra.in).\n"
            "Analyze the business strictly from the verified crawl facts below. NEVER claim a feature is missing if marked unknown; phrase gaps as hypotheses to verify.\n"
            f"Business: {business.name}\nIndustry: {business.industry}\nCity: {business.city}, {business.country}\n"
            f"Description: {business.description}\nTech signals: {site.tech_signals if site else []}\n"
            f"Capabilities observed: {caps}\nPages:\n{pages_context or 'No pages crawled.'}\n\n"
            'Return strict JSON with keys: business_overview (string), target_customers (string), products_services (array of strings), '
            'ux_summary (string), enquiry_process (string), suggested_sales_approach (string), consultant_summary (string).'
        )
        raw_ai, prov, mod, _err = generate_text(
            ai_prompt,
            system_prompt="Return only valid JSON. Be factual, concise, and free of hype or clichés.",
            db=db,
            force_provider=force_provider,
            expect_json=True,
        )
        parsed = parse_json_safely(raw_ai)
        if parsed:
            provider_used = prov
            model_used = mod
            overview = str(parsed.get("business_overview") or overview)
            target_customers = str(parsed.get("target_customers") or f"Customers seeking {business.industry or 'services'} in {business.city or business.country}")
            products_services = [str(x) for x in parsed.get("products_services", []) if x][:8]
            ux_summary = str(parsed.get("ux_summary") or "UX assessed from structural HTML signals; visual review recommended.")
            enquiry_process = str(parsed.get("enquiry_process") or ("Website form detected." if caps.get("contact_form") == "detected" else "Unknown / verify during discovery."))
            sales_approach = str(parsed.get("suggested_sales_approach") or "Open with a brief, factual observation and ask how they currently handle customer enquiries and follow-ups.")
            consultant_summary = str(parsed.get("consultant_summary") or overview)
        else:
            if prov in ("ollama_unavailable", "openai_unavailable", "openai_unconfigured"):
                provider_used = f"rule_engine ({prov})"
            target_customers = f"Local and regional buyers searching for {business.industry or 'services'} in {business.city or business.country}."
            products_services = [business.category or business.industry] if (business.category or business.industry) else []
            ux_summary = (
                "Responsive viewport detected and HTTPS active." if (site and site.is_https and site.has_viewport_meta)
                else "Structural HTML signals captured; manual UX verification recommended before quoting."
            )
            enquiry_process = (
                "Enquiry form observed on inspected pages." if caps.get("contact_form") == "detected"
                else "Public enquiry mechanism could not be verified automatically."
            )
            sales_approach = (
                f"Lead with a concise note tailored to {business.industry or 'their sector'} in {business.city or 'their market'}. "
                "Verify current enquiry, booking, and internal tracking workflow before pitching a specific Optivra build."
            )
            consultant_summary = (
                f"{overview} Analysis reflects verified public signals only"
                f"{f' across {site.page_count_crawled} page(s)' if site and site.page_count_crawled else ''}; "
                "unverified features remain marked as unknown."
            )

        priority_score = 45
        if business.website_url:
            priority_score += 10
        if any(c.contact_type == "email" for c in business.contacts):
            priority_score += 12
        if any(c.contact_type == "phone" for c in business.contacts):
            priority_score += 8
        if site and site.crawl_status == "success":
            priority_score += 10
        if challenges:
            priority_score += min(15, len(challenges) * 5)
        priority_score = max(15, min(98, priority_score))

        confidence_score = 35 if (not site or site.crawl_status not in ("success", "partial")) else min(92, 55 + (site.page_count_crawled * 7))

        mobile_signal = "unknown"
        if site and site.has_viewport_meta is True:
            mobile_signal = "responsive_meta_present"
        elif site and site.has_viewport_meta is False:
            mobile_signal = "missing_viewport_meta"

        perf_signal = "unknown"
        if site and site.load_time_ms is not None:
            perf_signal = "fast" if site.load_time_ms < 1200 else "moderate" if site.load_time_ms < 2800 else "slow"

        report = ResearchReport(
            business_id=business.id,
            website_id=site.id if site else None,
            provider_used=provider_used,
            model_used=model_used,
            business_overview=overview,
            products_services=products_services,
            target_customers=target_customers,
            digital_presence_summary=(
                f"Inspected {site.page_count_crawled} public page(s) at {site.url} (HTTP {site.http_status})."
                if site and site.crawl_status == "success"
                else (site.crawl_error if site else "No website crawled.")
            ),
            website_quality_score=quality_score,
            mobile_usability_signal=mobile_signal,
            performance_signal=perf_signal,
            ux_summary=ux_summary,
            ordering_capability=str(caps.get("online_ordering", "unknown")),
            booking_capability=str(caps.get("online_booking", "unknown")),
            enquiry_process=enquiry_process,
            automation_opportunities=automation_ops,
            identified_challenges=challenges,
            improvement_areas=improvements,
            suggested_sales_approach=sales_approach,
            priority_score=priority_score,
            confidence_score=confidence_score,
            consultant_summary=consultant_summary,
            status="completed" if (not site or site.crawl_status in ("success", "partial")) else "partial",
            created_by=actor.id if actor else None,
        )
        db.add(report)
        db.flush()

        for ev in evidence_dicts:
            db.add(
                ResearchEvidence(
                    report_id=report.id,
                    business_id=business.id,
                    category=ev["category"],
                    claim=ev["claim"],
                    classification=ev["classification"],
                    evidence_snippet=ev["evidence_snippet"],
                    source_url=ev["source_url"],
                    confidence=ev["confidence"],
                )
            )

        business.lead_score = priority_score
        business.priority = "critical" if priority_score >= 85 else "high" if priority_score >= 70 else "medium" if priority_score >= 45 else "low"
        if business.pipeline_item and business.pipeline_item.stage in ("new", "discovered"):
            business.pipeline_item.stage = "researched"
            business.pipeline_item.probability = max(business.pipeline_item.probability, 25)

        db.commit()
        db.refresh(report)
        return report
