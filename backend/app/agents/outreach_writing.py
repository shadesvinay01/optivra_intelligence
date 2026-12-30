from __future__ import annotations

from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.entities import Business, OutreachMessage, ResearchReport, ServiceRecommendation, User
from app.services.llm_provider import generate_text


class OutreachWritingAgent:
    """Agent 5: Generates grounded, natural B2B communications with zero AI hype."""

    def _context(
        self,
        business: Business,
        report: Optional[ResearchReport],
        recs: List[ServiceRecommendation],
    ) -> Dict[str, str]:
        top_service = recs[0].service_name if recs else "workflow automation and digital systems"
        top_reason = recs[0].relevance_reason if recs else "streamlining customer enquiry handling and operations"
        observation = (
            report.digital_presence_summary
            if (report and report.digital_presence_summary and "No website" not in report.digital_presence_summary)
            else f"your listing in {business.city or 'your city'} under {business.industry or 'your sector'}"
        )
        return {
            "name": business.name,
            "city": business.city or "your area",
            "industry": business.industry or "your industry",
            "top_service": top_service,
            "top_reason": top_reason,
            "observation": observation,
        }

    def _deterministic_draft(self, channel: str, ctx: Dict[str, str], sender_name: str) -> Tuple[str, str]:
        n, city, ind = ctx["name"], ctx["city"], ctx["industry"]
        svc, reason = ctx["top_service"], ctx["top_reason"]
        obs = ctx["observation"]

        if channel == "cold_email":
            return (
                f"Quick question about {n}'s enquiry workflow",
                f"Hi {n} team,\n\n"
                f"I was reviewing {ind.lower()} businesses in {city} and came across {n} ({obs}).\n\n"
                f"At Optivra (https://optivra.in), we help businesses streamline customer enquiries, software workflows, and digital operations. "
                f"Based on what is publicly visible, {svc} may be worth a brief look because {reason[0].lower() + reason[1:]}\n\n"
                f"I'm not assuming this is a priority right now—how are you currently managing incoming enquiries and follow-ups? "
                f"If useful, I can share a short 10-minute walkthrough tailored to your team.\n\n"
                f"Best regards,\n{sender_name}\nOptivra | https://optivra.in",
            )
        if channel == "email_followup_1":
            return (
                f"Re: {n}'s enquiry workflow",
                f"Hi {n} team,\n\n"
                f"Just floating my previous note to the top of your inbox. "
                f"If {svc.lower()} isn't on your roadmap right now, no problem at all.\n\n"
                f"If it would help, I can send over a one-page note outlining the specific workflow we've been mapping for {ind.lower()} teams in {city}.\n\n"
                f"Regards,\n{sender_name}\nOptivra",
            )
        if channel == "email_followup_2":
            return (
                f"Idea for {n} ({city})",
                f"Hi {n} team,\n\n"
                f"One practical question: when a customer reaches out after hours, how does your team capture and follow up on that enquiry today?\n\n"
                f"We built simple, maintainable setups around {svc.lower()} for teams that want fewer dropped leads without adding heavy software overhead.\n\n"
                f"Happy to share specifics if relevant.\n\n"
                f"Best,\n{sender_name}\nOptivra",
            )
        if channel == "email_followup_final":
            return (
                f"Closing the loop — {n}",
                f"Hi {n} team,\n\n"
                f"I'll close the loop here so I don't crowd your inbox. If improving {svc.lower()} or automating manual follow-ups comes up later this quarter, feel free to reply anytime.\n\n"
                f"Wishing the team at {n} a strong quarter ahead.\n\n"
                f"Best regards,\n{sender_name}\nOptivra | https://optivra.in",
            )
        if channel == "whatsapp_intro":
            return (
                "",
                f"Hello {n} team, this is {sender_name} from Optivra (optivra.in). "
                f"I came across your business in {city} while researching {ind.lower()} operators. "
                f"Quick question—are you currently looking at {svc.lower()} or automating customer follow-ups? "
                f"Happy to share a brief outline if relevant, otherwise no worries at all.",
            )
        if channel == "linkedin_connect":
            return (
                "",
                f"Hi — I came across {n} while researching {ind.lower()} teams in {city}. "
                f"I work with Optivra on practical software and automation workflows. Would be glad to connect.",
            )
        if channel == "linkedin_followup":
            return (
                "",
                f"Thanks for connecting. Out of curiosity, how does {n} currently handle incoming customer enquiries and follow-up tracking? "
                f"We often compare notes with {ind.lower()} teams in {city} on keeping that lightweight.",
            )
        if channel == "call_script":
            return (
                "",
                f"Opening:\n\"Hi, this is {sender_name} calling from Optivra. Do you have two minutes so I can explain why I'm calling and you can decide if it's relevant?\"\n\n"
                f"Context:\n\"I was looking at {ind.lower()} businesses in {city} and came across {n}. We help teams simplify enquiry handling, digital workflows, and custom tools—specifically around {svc.lower()}.\"\n\n"
                f"Discovery Question:\n\"Before I suggest anything—how are you currently handling customer enquiries, bookings or quotes, and follow-ups?\"\n\n"
                f"Close:\n\"If it sounds worth comparing, would a 15-minute call later this week work to walk through how this could fit {n}?\"",
            )
        if channel == "discovery_questions":
            return (
                "",
                f"1. Where do most of {n}'s enquiries come from today (phone, WhatsApp, website, walk-ins, referrals)?\n"
                f"2. What happens between a customer's first message and a confirmed booking/order/quote?\n"
                f"3. Which repetitive task takes up the most staff time each week?\n"
                f"4. Are there tools or spreadsheets currently used to track leads, orders, or follow-ups?\n"
                f"5. If you could fix one digital or workflow bottleneck in the next 60 days, which would matter most?",
            )
        # objection_handling
        return (
            "",
            "• \"We already have a website / vendor.\"\n"
            "  → \"That's great—we rarely suggest replacing something that works. We usually look at gaps like follow-up automation or internal workflows that sit alongside what you already have.\"\n\n"
            "• \"We're not interested right now / send details.\"\n"
            "  → \"Understood. I'll send a concise one-page email rather than take more time. What's the best email to reach you at?\"\n\n"
            "• \"Budget is tight.\"\n"
            "  → \"Makes complete sense. We typically start with one narrow workflow pilot so the scope and payback stay clear before any larger build.\"",
        )

    def run(
        self,
        db: Session,
        business: Business,
        report: Optional[ResearchReport],
        recs: List[ServiceRecommendation],
        channels: List[str],
        sender_name: str = "Optivra Team",
        actor: Optional[User] = None,
        force_provider: Optional[str] = None,
    ) -> List[OutreachMessage]:
        ctx = self._context(business, report, recs)
        created: List[OutreachMessage] = []

        for channel in channels:
            subj, body = self._deterministic_draft(channel, ctx, sender_name)
            provider_used = "template_engine"
            model_used = ""

            if force_provider != "template_engine":
                prompt = (
                    f"Write a concise, natural, human B2B {channel.replace('_', ' ')} for {ctx['name']} "
                    f"({ctx['industry']} in {ctx['city']}).\n"
                    f"Context: {ctx['observation']}.\n"
                    f"Relevant Optivra service: {ctx['top_service']} because {ctx['top_reason']}.\n"
                    f"Sender: {sender_name} from Optivra (https://optivra.in).\n"
                    "Strict rules: NO hype, NO fake compliments, NO fabricated problems, NO clichés like 'hope this email finds you well' or 'game-changer'. "
                    "Plain text only."
                )
                if channel.startswith(("cold_email", "email_followup")):
                    prompt += "\nFormat as:\nSUBJECT: <line>\nBODY:\n<text>"
                raw, prov, mod, _err = generate_text(
                    prompt,
                    system_prompt="You are an experienced B2B business development consultant writing short, grounded outreach.",
                    db=db,
                    force_provider=force_provider,
                )
                if raw:
                    provider_used = prov
                    model_used = mod
                    if channel.startswith(("cold_email", "email_followup")) and "SUBJECT:" in raw and "BODY:" in raw:
                        parts = raw.split("BODY:", 1)
                        subj = parts[0].replace("SUBJECT:", "").strip()[:280]
                        body = parts[1].strip()
                    else:
                        body = raw.strip()
                elif prov in ("ollama_unavailable", "openai_unavailable", "openai_unconfigured"):
                    provider_used = f"template_engine ({prov})"

            msg = OutreachMessage(
                business_id=business.id,
                report_id=report.id if report else None,
                channel_type=channel,
                subject=subj,
                body=body,
                status="draft",
                provider_used=provider_used,
                model_used=model_used,
                created_by=actor.id if actor else None,
            )
            db.add(msg)
            created.append(msg)

        db.commit()
        for m in created:
            db.refresh(m)
        return created
