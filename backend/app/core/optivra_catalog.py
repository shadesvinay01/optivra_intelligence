from __future__ import annotations

from typing import Dict, List

OPTIVRA_SERVICES: List[Dict[str, object]] = [
    {
        "key": "website_development",
        "name": "Website Development",
        "category": "Web & Digital Presence",
        "description": "Fast, conversion-focused websites built for search visibility and mobile enquiries.",
        "signals": ["no_website", "broken_site", "no_https"],
    },
    {
        "key": "website_redesign",
        "name": "Website Redesign",
        "category": "Web & Digital Presence",
        "description": "Modern UX overhaul improving clarity, mobile usability, speed, and lead capture.",
        "signals": ["poor_mobile", "slow_load", "weak_cta", "outdated_layout"],
    },
    {
        "key": "web_applications",
        "name": "Web Applications",
        "category": "Software Engineering",
        "description": "Custom customer portals, booking systems, ordering apps, and internal web platforms.",
        "signals": ["no_booking", "no_ordering", "manual_portal"],
    },
    {
        "key": "mobile_applications",
        "name": "Mobile Applications",
        "category": "Software Engineering",
        "description": "Native and cross-platform Android/iOS apps for customer loyalty, ordering, or field ops.",
        "signals": ["repeat_consumer_industry", "field_operations"],
    },
    {
        "key": "custom_software",
        "name": "Custom Software Development",
        "category": "Software Engineering",
        "description": "Tailored software replacing spreadsheet-heavy or disconnected operational workflows.",
        "signals": ["multi_branch", "complex_ops", "manufacturing_or_logistics"],
    },
    {
        "key": "whatsapp_automation",
        "name": "WhatsApp Automation",
        "category": "Automation",
        "description": "Automated enquiry replies, appointment reminders, catalogue sharing, and order updates on WhatsApp.",
        "signals": ["phone_heavy", "no_booking", "local_service", "hospitality_or_clinic"],
    },
    {
        "key": "business_process_automation",
        "name": "Business Process Automation",
        "category": "Automation",
        "description": "Eliminate repetitive data entry, quote generation, invoicing, and follow-up handoffs.",
        "signals": ["manual_enquiry", "high_admin_volume"],
    },
    {
        "key": "workflow_automation",
        "name": "Workflow Automation",
        "category": "Automation",
        "description": "Connect email, forms, sheets, CRM, and billing into reliable automated workflows.",
        "signals": ["contact_form_only", "multiple_tools"],
    },
    {
        "key": "api_integrations",
        "name": "API Integrations",
        "category": "Automation",
        "description": "Integrate payment gateways, booking engines, accounting tools, ERPs, and third-party APIs.",
        "signals": ["ecommerce_or_booking", "multi_tool_stack"],
    },
    {
        "key": "ai_chatbots",
        "name": "AI Chatbots",
        "category": "AI & Data",
        "description": "24/7 website and WhatsApp assistants trained on verified FAQs, services, and booking flows.",
        "signals": ["high_faq_volume", "no_live_chat", "service_business"],
    },
    {
        "key": "ai_development",
        "name": "AI Development",
        "category": "AI & Data",
        "description": "Applied AI features such as document extraction, smart routing, and sales/support copilots.",
        "signals": ["document_heavy", "high_ticket_b2b"],
    },
    {
        "key": "machine_learning",
        "name": "Machine Learning",
        "category": "AI & Data",
        "description": "Demand forecasting, lead scoring, pricing optimization, and anomaly detection models.",
        "signals": ["data_rich_ops", "inventory_or_manufacturing"],
    },
    {
        "key": "data_science",
        "name": "Data Science",
        "category": "AI & Data",
        "description": "Statistical modeling, customer segmentation, and conversion analysis on business datasets.",
        "signals": ["multi_branch", "high_transaction_volume"],
    },
    {
        "key": "business_analytics",
        "name": "Business Analytics",
        "category": "Analytics & Ops",
        "description": "Centralized KPI tracking across enquiries, sales, operations, and retention.",
        "signals": ["multi_branch", "growing_b2b", "inventory_or_manufacturing"],
    },
    {
        "key": "data_dashboards",
        "name": "Data Dashboards",
        "category": "Analytics & Ops",
        "description": "Executive dashboards consolidating sales, branch performance, and financial metrics.",
        "signals": ["multi_branch", "real_estate_or_b2b"],
    },
    {
        "key": "crm_development",
        "name": "CRM Development",
        "category": "Analytics & Ops",
        "description": "Custom lead management, follow-up tracking, and pipeline visibility tailored to the sales team.",
        "signals": ["real_estate_or_b2b", "high_ticket_enquiry", "no_crm_signal"],
    },
    {
        "key": "erp_solutions",
        "name": "ERP Solutions",
        "category": "Analytics & Ops",
        "description": "Integrated inventory, procurement, billing, HR, and production tracking for operations teams.",
        "signals": ["manufacturing_or_logistics", "multi_branch"],
    },
]

OPTIVRA_SERVICE_MAP: Dict[str, Dict[str, object]] = {s["key"]: s for s in OPTIVRA_SERVICES}
