import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CRM_API_URL, getSignupUrl } from "../config/crmLinks";

const FALLBACK_PLANS = [
    {
        slug: "starter",
        name: "Starter Plan",
        tagline: "Ideal for small agencies, clinics, institutes and startups getting started",
        priceMonthly: 999,
        priceYearly: 9990,
        isPopular: false,
        features: [
            "Up to 5 Team Members",
            "Up to 1,000 Active Leads",
            "1 Specialized Industry Suite (e.g. Real Estate or Coaching)",
            "Core Sales CRM & Attendance Tracking",
            "Standard Quotation & Invoicing",
            "Community & Email Support",
        ],
    },
    {
        slug: "pro",
        name: "Professional Suite",
        tagline: "Best for growing multi-department businesses that need full automation",
        priceMonthly: 2999,
        priceYearly: 29990,
        isPopular: true,
        features: [
            "Up to 25 Team Members",
            "Up to 10,000 Active Leads",
            "Up to 3 Specialized Industry Suites",
            "Full HRM (Recruitment, Policies, Appraisals)",
            "Complete Finance & Payroll Processing",
            "WhatsApp Click-to-Chat & Template Engine",
            "Dynamic UPI QR Codes on Invoices",
            "Priority Support",
        ],
    },
    {
        slug: "enterprise",
        name: "Enterprise Scale",
        tagline: "For established firms, hospital chains, real estate developers and conglomerates",
        priceMonthly: 7999,
        priceYearly: 79990,
        isPopular: false,
        features: [
            "Unlimited Team Members",
            "Unlimited Leads & Contacts",
            "All 11 Industry Suites Unlocked",
            "AI Lead Scoring & Automated Workflows",
            "Public Embeddable Lead Capture Widgets",
            "Custom Role Permissions & Multi-Branch Hub",
            "99.9% Uptime SLA & Priority Support",
            "Custom Domain & Brand Whitelabeling",
        ],
    },
];

function Pricing() {
    const [billingCycle, setBillingCycle] = useState("monthly"); // monthly or annual
    const [openFaqIndex, setOpenFaqIndex] = useState(null);
    const [plans, setPlans] = useState(FALLBACK_PLANS);

    useEffect(() => {
        let active = true;
        fetch(`${CRM_API_URL}/subscription/plans`)
            .then((res) => (res.ok ? res.json() : null))
            .then((json) => {
                if (active && json?.success && Array.isArray(json.data) && json.data.length > 0) {
                    setPlans(json.data);
                }
            })
            .catch(() => {
                // Keep synced fallback plans when marketing site runs offline from API
            });
        return () => {
            active = false;
        };
    }, []);

    const faqs = [
        {
            question: "Can I change plans later?",
            answer: "Yes! You can upgrade or switch your workspace plan anytime from My Subscription inside your CRM.",
        },
        {
            question: "What payment methods do you accept?",
            answer: "We process payments securely through Razorpay (UPI, Credit/Debit Cards, Net Banking, Wallets) and issue GST tax invoices automatically.",
        },
        {
            question: "Is there a free trial?",
            answer: "Yes! Every workspace starts with a 14-day free trial. No credit card is required to sign up.",
        },
        {
            question: "What happens when I exceed my lead or seat limit?",
            answer: "Your existing data stays completely safe. You can upgrade your tier instantly with Razorpay to unlock higher team seat, lead, branch, and storage quotas.",
        },
    ];

    const formatPrice = (price) => {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 0,
        }).format(price);
    };

    const toggleFaq = (index) => {
        setOpenFaqIndex(openFaqIndex === index ? null : index);
    };

    const apiCycle = billingCycle === "annual" ? "yearly" : "monthly";

    return (
        <div className="bg-gradient-to-b from-white to-slate-50">
            {/* Hero Section */}
            <section className="pt-20 sm:pt-24 pb-12 sm:pb-16 md:pb-20">
                <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
                    <div className="text-center">
                        <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-slate-900">
                            Simple, Transparent SaaS Pricing
                        </h1>
                        <p className="mt-4 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto">
                            Choose the perfect workspace tier for your business. Every plan starts with a 14-day free trial.
                        </p>

                        {/* Billing Toggle */}
                        <div className="mt-8 inline-flex items-center gap-4 rounded-full bg-slate-100 p-1">
                            <button
                                onClick={() => setBillingCycle("monthly")}
                                className={`px-6 py-2.5 rounded-full text-sm font-semibold transition-all ${billingCycle === "monthly"
                                    ? "bg-white text-slate-900 shadow-sm"
                                    : "text-slate-600 hover:text-slate-900"
                                    }`}
                            >
                                Monthly
                            </button>
                            <button
                                onClick={() => setBillingCycle("annual")}
                                className={`px-6 py-2.5 rounded-full text-sm font-semibold transition-all ${billingCycle === "annual"
                                    ? "bg-white text-slate-900 shadow-sm"
                                    : "text-slate-600 hover:text-slate-900"
                                    }`}
                            >
                                Annual
                                <span className="ml-2 text-xs text-green-600 font-bold">2 Months Free</span>
                            </button>
                        </div>
                    </div>

                    {/* Pricing Cards */}
                    <div className="mt-12 sm:mt-16 grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
                        {plans.map((plan) => {
                            const monthlyPrice = Number(plan.priceMonthly || 0);
                            const annualPrice = Number(plan.priceYearly || monthlyPrice * 10);
                            const displayedPrice = billingCycle === "monthly" ? monthlyPrice : annualPrice;

                            return (
                                <div
                                    key={plan.slug}
                                    className={`relative rounded-2xl bg-white p-6 sm:p-8 shadow-lg transition-all hover:shadow-xl ${plan.isPopular
                                        ? "ring-2 ring-[#4f46e5] md:scale-105"
                                        : "ring-1 ring-slate-200"
                                        }`}
                                >
                                    {/* Badge */}
                                    {plan.isPopular && (
                                        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                                            <span className="inline-flex items-center rounded-full bg-gradient-to-r from-[#4f46e5] to-[#818cf8] px-4 py-1.5 text-xs font-bold text-white shadow-lg">
                                                Most Popular
                                            </span>
                                        </div>
                                    )}

                                    {/* Plan Header */}
                                    <div className="text-center">
                                        <h3 className="text-xl font-bold text-slate-900">{plan.name}</h3>
                                        <p className="mt-2 text-sm text-slate-600">{plan.tagline}</p>

                                        {/* Price */}
                                        <div className="mt-6">
                                            <div className="flex items-baseline justify-center gap-2">
                                                <span className="text-4xl font-bold text-slate-900">
                                                    {formatPrice(displayedPrice)}
                                                </span>
                                                <span className="text-slate-600">
                                                    / {billingCycle === "monthly" ? "month" : "year"}
                                                </span>
                                            </div>
                                            {billingCycle === "annual" && monthlyPrice * 12 > annualPrice && (
                                                <p className="mt-1 text-sm text-green-600 font-semibold">
                                                    Save {formatPrice(monthlyPrice * 12 - annualPrice)} per year
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* CTA Button */}
                                    <a
                                        href={getSignupUrl(plan.slug, apiCycle)}
                                        className={`mt-6 block text-center w-full rounded-lg px-6 py-3.5 text-base font-semibold transition-all ${plan.isPopular
                                            ? "bg-gradient-to-r from-[#4f46e5] to-[#818cf8] text-white hover:shadow-lg hover:shadow-indigo-300 hover:-translate-y-0.5"
                                            : "bg-slate-100 text-slate-900 hover:bg-slate-200"
                                            }`}
                                    >
                                        Start 14-Day Free Trial
                                    </a>

                                    {/* Features */}
                                    <div className="mt-8 space-y-3">
                                        <p className="text-sm font-semibold text-slate-900">What&apos;s included:</p>
                                        <ul className="space-y-3">
                                            {(plan.features || []).map((feature, idx) => (
                                                <li key={idx} className="flex items-start gap-3">
                                                    <svg
                                                        className="h-5 w-5 shrink-0 text-[#4f46e5] mt-0.5"
                                                        fill="none"
                                                        stroke="currentColor"
                                                        viewBox="0 0 24 24"
                                                    >
                                                        <path
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                            strokeWidth={2.5}
                                                            d="M5 13l4 4L19 7"
                                                        />
                                                    </svg>
                                                    <span className="text-sm text-slate-600">{feature}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* FAQ Section */}
            <section className="py-12 sm:py-16 bg-white">
                <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
                    <div className="text-center mb-12">
                        <h2 className="text-3xl sm:text-4xl font-bold text-slate-900">
                            Frequently Asked Questions
                        </h2>
                    </div>

                    <div className="max-w-[1400px] mx-auto space-y-4">
                        {faqs.map((faq, idx) => (
                            <div
                                key={idx}
                                className="rounded-xl bg-slate-50 border border-slate-200 overflow-hidden transition-all hover:border-indigo-300"
                            >
                                <button
                                    onClick={() => toggleFaq(idx)}
                                    className="w-full flex items-center justify-between p-6 text-left"
                                >
                                    <h3 className="text-lg font-semibold text-slate-900 pr-4">{faq.question}</h3>
                                    <svg
                                        className={`w-6 h-6 text-slate-600 shrink-0 transition-transform ${openFaqIndex === idx ? 'rotate-180' : ''}`}
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                    </svg>
                                </button>
                                {openFaqIndex === idx && (
                                    <div className="px-6 pb-6">
                                        <p className="text-slate-600">{faq.answer}</p>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* CTA Section */}
            <section className="py-12 sm:py-16 bg-gradient-to-r from-[#4f46e5] to-[#818cf8]">
                <div className="mx-auto max-w-[1400px] px-4 sm:px-6 text-center">
                    <h2 className="text-3xl sm:text-4xl font-bold text-white">
                        Ready to supercharge your sales?
                    </h2>
                    <p className="mt-4 text-lg text-indigo-100 max-w-2xl mx-auto">
                        Start your 14-day free trial today. No credit card required.
                    </p>
                    <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
                        <a
                            href={getSignupUrl("pro", apiCycle)}
                            className="rounded-lg bg-white px-8 py-4 text-base font-bold text-[#4f46e5] transition hover:shadow-xl hover:-translate-y-0.5"
                        >
                            Start 14-Day Free Trial
                        </a>
                        <Link
                            to="/contact-us"
                            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                            className="rounded-lg border-2 border-white px-8 py-4 text-base font-bold text-white transition hover:bg-white/10"
                        >
                            Schedule a Demo
                        </Link>
                    </div>
                </div>
            </section>
        </div>
    );
}

export default Pricing;
