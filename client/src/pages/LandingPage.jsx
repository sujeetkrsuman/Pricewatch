import { Link } from 'react-router-dom';
import {
  TrendingDown, Bell, BarChart2, Search, ShieldCheck, Zap,
  ArrowRight, Star, Package
} from 'lucide-react';

const features = [
  {
    icon: Search,
    title: 'Search Products',
    desc: 'Find products listed on Amazon India and Flipkart and see all available prices side-by-side.',
    color: 'text-blue-600 bg-blue-50',
  },
  {
    icon: BarChart2,
    title: 'Price History Charts',
    desc: 'Visualise historical price trends. Know whether a "sale price" is actually a good deal.',
    color: 'text-emerald-600 bg-emerald-50',
  },
  {
    icon: Bell,
    title: 'Price Drop Alerts',
    desc: 'Set a target price and get notified the moment a product hits your budget.',
    color: 'text-violet-600 bg-violet-50',
  },
  {
    icon: ShieldCheck,
    title: 'Honest Data',
    desc: 'All prices are clearly labelled — verified live, stale, or manually logged. No fake data, ever.',
    color: 'text-amber-600 bg-amber-50',
  },
];

const steps = [
  { n: '1', title: 'Search a product', desc: 'Search by name or paste a product URL.' },
  { n: '2', title: 'Track it',           desc: 'Add the product to your watchlist in one click.' },
  { n: '3', title: 'Set a target price', desc: 'Tell us how much you want to pay.' },
  { n: '4', title: 'We alert you',       desc: 'Get a notification when the price drops.' },
];

export default function LandingPage() {
  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="gradient-hero text-white py-24 md:py-32 relative overflow-hidden">
        {/* Decorative circles */}
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-white/5 rounded-full -translate-y-1/2 translate-x-1/3 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-white/5 rounded-full translate-y-1/2 -translate-x-1/3 pointer-events-none" />

        <div className="page-container relative">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm border border-white/20 rounded-full px-4 py-1.5 text-sm font-medium mb-6 animate-fade-in">
              <Zap className="w-4 h-4 text-amber-300" />
              Track prices on Amazon &amp; Flipkart India
            </div>

            <h1 className="text-4xl md:text-5xl lg:text-6xl font-display font-bold leading-tight mb-6 animate-slide-up">
              Never overpay again.
              <span className="block text-blue-300">Buy smarter.</span>
            </h1>

            <p className="text-lg text-blue-100 mb-8 max-w-xl leading-relaxed animate-slide-up">
              PriceWatch tracks prices across top Indian stores, plots price history charts, and
              alerts you the moment a product hits your target price.
            </p>

            <div className="flex flex-wrap gap-3 animate-slide-up">
              <Link to="/dashboard" className="btn bg-white text-primary-700 hover:bg-blue-50 btn-lg font-semibold shadow-lg hover:shadow-xl transition-all">
                Start tracking now <ArrowRight className="w-5 h-5" />
              </Link>
              <Link to="/search" className="btn bg-white/10 hover:bg-white/20 border border-white/30 text-white btn-lg backdrop-blur-sm transition-all">
                Search &amp; compare
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="page-section bg-white">
        <div className="page-container">
          <div className="text-center mb-12">
            <h2 className="section-title mb-2">Everything you need to save money</h2>
            <p className="section-subtitle text-slate-500 max-w-xl mx-auto">
              PriceWatch gives you the tools online shoppers actually need.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f) => (
              <div key={f.title} className="card-hover p-6 flex flex-col gap-3 animate-fade-in">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${f.color}`}>
                  <f.icon className="w-5 h-5" />
                </div>
                <h3 className="font-semibold text-slate-800">{f.title}</h3>
                <p className="text-slate-500 text-sm leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="page-section bg-surface-50">
        <div className="page-container">
          <div className="text-center mb-12">
            <h2 className="section-title mb-2">How it works</h2>
            <p className="section-subtitle">Simple, four-step setup.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((s, i) => (
              <div key={i} className="flex flex-col items-center text-center gap-3">
                <div className="w-12 h-12 rounded-full bg-primary-600 text-white font-display font-bold text-lg flex items-center justify-center shadow-glow-blue">
                  {s.n}
                </div>
                <h3 className="font-semibold text-slate-800">{s.title}</h3>
                <p className="text-slate-500 text-sm">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="page-section bg-primary-700 text-white">
        <div className="page-container text-center">
          <Package className="w-12 h-12 mx-auto mb-4 text-blue-300" />
          <h2 className="text-3xl font-display font-bold mb-3">Start tracking prices today</h2>
          <p className="text-blue-200 mb-8 max-w-md mx-auto">
            Jump straight into tracking products and setting alerts — no account required.
          </p>
          <Link to="/dashboard" className="btn bg-white text-primary-700 hover:bg-blue-50 btn-lg font-semibold shadow-lg">
            Open dashboard <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-surface-900 text-slate-400 py-8">
        <div className="page-container flex flex-col sm:flex-row items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2 font-display font-bold text-white">
            <TrendingDown className="w-5 h-5 text-primary-400" />
            PriceWatch
          </div>
          <p>PriceWatch · Live price tracking &amp; verified history</p>
          <div className="flex gap-4">
            <Link to="/login" className="hover:text-white transition-colors">Sign in</Link>
            <Link to="/register" className="hover:text-white transition-colors">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
