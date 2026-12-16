import { useState } from 'react';
import { 
  Shield, 
  RefreshCcw, 
  Globe, 
  Play, 
  Tags, 
  Users, 
  Lock, 
  HardDrive, 
  AlertTriangle, 
  HelpCircle,
  ArrowRight
} from 'lucide-react';

function App() {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const form = e.currentTarget;
    const data = new FormData(form);
    
    try {
      await fetch("https://formspree.io/f/xaewqbbg", {
        method: "POST",
        body: data,
        headers: {
          'Accept': 'application/json'
        }
      });
      setIsSubmitted(true);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const scrollToForm = () => {
    document.getElementById('interest-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-surface font-sans selection:bg-white/20">
      
      {/* Immersive Background */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-surfaceHighlight/30 via-surface to-surface pointer-events-none -z-10" />

      {/* Navigation */}
      <nav className="max-w-7xl mx-auto px-6 py-8 flex justify-between items-center relative z-10">
        <div className="flex items-baseline gap-2 cursor-default select-none">
          <span className="font-serif italic text-2xl text-white tracking-tight">CBEATS.</span>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 pb-32">
        
        {/* 1. Hero Section */}
        <section className="pt-24 pb-20 max-w-5xl animate-fade-in">
          <h1 className="font-display text-6xl md:text-8xl lg:text-[110px] uppercase tracking-tighter text-white leading-[0.85] mb-10">
            Your studio.<br />Everywhere.<br />
            <span className="text-white/30">Without the fear of losing anything.</span>
          </h1>
          <p className="text-white/60 text-xl md:text-2xl leading-relaxed mb-12 max-w-3xl font-sans">
            I'm building CBeats right now because I was sick of external hard drives, lost project files, and asking myself "which version was the final one again". Everything is backed up automatically, everything is available everywhere — whether in your own room or a friend's studio.
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <button onClick={scrollToForm} className="bg-white text-surface px-10 py-5 rounded-2xl font-bold uppercase tracking-widest text-sm hover:bg-white/90 transition-transform hover:-translate-y-1">
              I want in
            </button>
            <div className="text-white/40 text-sm max-w-xs font-sans">
              It's not finished yet. I'm looking for people who dig the idea and can tell me what they actually need.
            </div>
          </div>
        </section>

        {/* Screenshot: Dashboard */}
        <div className="my-24 w-full bg-white/5 rounded-3xl shadow-2xl relative overflow-hidden group border border-white/5">
          <img src="/screenshots/2.png" alt="CBeats Dashboard" className="w-full h-auto object-cover" />
        </div>

        {/* 2. Problem Section */}
        <section className="py-24">
          <div className="grid lg:grid-cols-4 gap-12">
            <div className="lg:col-span-1">
              <h2 className="font-display uppercase tracking-tight text-4xl text-white/40 mb-6">
                Sound familiar?<br />It does to me.
              </h2>
              <p className="text-white/50 leading-relaxed text-sm font-sans">
                That's not a character flaw of us producers. That's just how you have to work when you use tools that were never built for music.
              </p>
            </div>
            <div className="lg:col-span-3 grid md:grid-cols-2 gap-x-12 gap-y-16">
              {[
                { icon: HardDrive, title: "Scattered across 3 hard drives", desc: "Samples here, projects there, stems somewhere else. I didn't even know where my stuff was anymore." },
                { icon: AlertTriangle, title: "The fear of the next crash", desc: "Laptop freezes, hard drive dies — and the project you've been working on for 3 weeks is gone." },
                { icon: HelpCircle, title: '"final_v2_ MASTER_ reallyfinal_ new.flp"', desc: "15 versions in one folder. No idea which one is the current one." },
                { icon: Globe, title: "Only available at home", desc: "You're at a buddy's studio and you're missing exactly the samples you wanted to bring." },
                { icon: Users, title: "Transfer chaos with friends", desc: "Sending links back and forth and completely losing track of who has the current version." },
              ].map((problem, idx) => (
                <div key={idx} className="flex gap-6 items-start">
                  <div className="mt-1 text-white/30 shrink-0">
                    <problem.icon size={32} strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-white font-display text-xl uppercase tracking-tight mb-3 break-words">{problem.title}</h3>
                    <p className="text-white/50 leading-relaxed">{problem.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Solution Section */}
        <section className="py-32 border-t border-white/5">
          <div className="text-center mb-24">
            <h2 className="font-display text-5xl md:text-7xl uppercase tracking-tighter text-white leading-[0.9] mb-8">
              One place for everything.<br />Automatically backed up.<br />Everywhere you go.
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-20 items-center">
            <div className="space-y-8">
              {[
                ["Scattered across 3 drives", "One place for everything"],
                ["Fear of data loss", "Automatically backed up"],
                ["\"Which version was that?\"", "Automatic versioning"],
                ["Only available at home", "Accessible everywhere"],
                ["Transfer chaos", "Collaborating in the same place"],
              ].map(([before, after], idx) => (
                <div key={idx} className="flex items-center gap-6">
                  <div className="text-white/30 font-sans line-through decoration-white/20 w-5/12 text-right text-lg">{before}</div>
                  <div className="text-white/20 flex-shrink-0"><ArrowRight size={20} /></div>
                  <div className="text-white font-display uppercase tracking-tight w-6/12 text-xl">{after}</div>
                </div>
              ))}
            </div>
            
            <div className="bg-white/5 rounded-[40px] p-12 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
              <h3 className="font-display text-3xl md:text-5xl uppercase tracking-tight text-white mb-6 relative z-10 leading-tight">Just privacy.</h3>
              <p className="text-white/60 leading-relaxed text-lg font-sans relative z-10">
                I'm building CBeats so that technically, your data only belongs to you. Not because other providers are insecure, but because I believe this is what the future of digital tools should look like. Creative work deserves real privacy. Not as a marketing promise. As a core principle that I'm building in from day one.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Features Section */}
        <section className="py-32 border-t border-white/5">
          <div className="grid lg:grid-cols-3 gap-16 mb-24">
            {[
              { icon: Shield, title: "No more data loss", desc: "Everything is backed up the second you save. No manual backups, no external drives needed." },
              { icon: RefreshCcw, title: "Automatic versions", desc: "Every change is recorded. You can always go back to an earlier version — no more 'final_v2' chaos." },
              { icon: Globe, title: "With you, everywhere", desc: "In your room, at a friend's studio, on the road — your entire studio is always within reach." },
              { icon: Play, title: "Instant playback", desc: "Tracks start playing straight in the browser, no downloads, no waiting — on any device." },
              { icon: Tags, title: "Auto-sorted", desc: "BPM, key, and loudness are detected automatically on upload. Never tag or search manually again." },
              { icon: Users, title: "Secure sharing", desc: "Share files using secure links. You always know exactly who listened to what." },
              { icon: Lock, title: "Private", desc: "Your files are encrypted before they even leave your computer. Nobody but you has access — not even me." },
              { icon: HardDrive, title: "Runs in your DAW", desc: "(Planned) Watch-folder sync for Ableton, FL Studio, etc. — your project folder syncs automatically in the background.", planned: true },
            ].map((feat, idx) => (
              <div key={idx} className="flex flex-col gap-4">
                <feat.icon size={28} className="text-white/30 mb-2" strokeWidth={1.5} />
                <h3 className="font-display text-2xl uppercase tracking-tight text-white flex items-center gap-3">
                  {feat.title}
                  {feat.planned && <span className="text-[10px] font-sans font-bold uppercase tracking-widest bg-white/10 px-2 py-1 rounded-md text-white/50">Planned</span>}
                </h3>
                <p className="text-white/50 text-base leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>

          {/* Screenshot: Player */}
          <div className="w-full bg-white/5 rounded-3xl shadow-2xl relative overflow-hidden group border border-white/5">
            <img src="/screenshots/4.png" alt="CBeats Audio Player" className="w-full h-auto object-cover" />
          </div>
        </section>

        {/* 5. Form Section & Why I build this */}
        <section id="interest-form" className="py-32 border-t border-white/5">
          <div className="grid lg:grid-cols-2 gap-20">
            <div>
              <h2 className="font-display text-5xl uppercase tracking-tighter text-white leading-tight mb-8">
                Just me and the idea.
              </h2>
              <div className="text-white/60 leading-relaxed text-lg mb-10 space-y-6">
                <p>
                  CBeats is a solo project right now. I'm building it because I missed exactly this tool myself — and I want to build it in a way that actually works for producers, not for a corporate roadmap.
                </p>
                <p>
                  That's why this isn't a sales page. I want to know: Does this feel the same for you as it does for me? What else would you need that's missing here?
                </p>
              </div>
              <p className="text-white/40 font-display text-2xl uppercase tracking-tight pl-6 border-l-2 border-white/10">
                "Drop your email below — not just for updates, but because I genuinely want to read what you have to say about your workflow."
              </p>
            </div>

            <div className="bg-white/5 rounded-[40px] p-10 md:p-14 relative">
              {isSubmitted ? (
                <div className="relative z-10 flex flex-col items-center justify-center py-20 text-center animate-fade-in">
                  <div className="w-16 h-16 bg-white/10 border border-white/20 rounded-full flex items-center justify-center mb-6">
                    <Shield className="text-white" size={32} />
                  </div>
                  <h3 className="font-display text-3xl uppercase tracking-widest text-white mb-4">Got it.</h3>
                  <p className="text-white/50 font-sans text-lg">Thanks for your honesty. I'll read through it.</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="relative z-10 flex flex-col gap-8">
                  
                  <div>
                    <label htmlFor="email" className="block font-display text-sm uppercase tracking-widest text-white/50 mb-3">Email Address *</label>
                    <input 
                      type="email" 
                      name="email" 
                      id="email" 
                      required
                      className="w-full bg-surface/50 border border-white/10 rounded-2xl px-6 py-5 text-white focus:outline-none focus:border-white/40 transition-colors text-lg" 
                      placeholder="you@studio.com"
                    />
                  </div>

                  <div>
                    <label htmlFor="painpoint" className="block font-display text-sm uppercase tracking-widest text-white/50 mb-3">What annoys you the most about your current workflow?</label>
                    <textarea 
                      name="painpoint" 
                      id="painpoint" 
                      rows={4}
                      className="w-full bg-surface/50 border border-white/10 rounded-2xl px-6 py-5 text-white focus:outline-none focus:border-white/40 transition-colors resize-none text-lg font-sans" 
                      placeholder="Any ideas or feedback you want to share..."
                    ></textarea>
                  </div>

                  <div>
                    <label htmlFor="budget" className="block font-display text-sm uppercase tracking-widest text-white/50 mb-3">What would you be willing to pay for this?</label>
                    <input 
                      type="text" 
                      name="budget" 
                      id="budget" 
                      className="w-full bg-surface/50 border border-white/10 rounded-2xl px-6 py-5 text-white focus:outline-none focus:border-white/40 transition-colors text-lg font-sans" 
                      placeholder="e.g. $10/month, one-time fee..."
                    />
                  </div>

                  <button type="submit" disabled={isSubmitting} className="mt-4 bg-white text-surface w-full py-5 rounded-2xl font-bold uppercase tracking-widest text-sm hover:bg-white/90 transition-transform hover:-translate-y-1 disabled:opacity-50 disabled:hover:translate-y-0">
                    {isSubmitting ? "Sending..." : "I want in"}
                  </button>
                  
                  <p className="text-center text-white/30 text-sm font-sans mt-2">
                    I read every answer myself — no team, no support inbox in between.
                  </p>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* 6. FAQ Section */}
        <section className="py-32 border-t border-white/5">
          <h2 className="font-display text-4xl uppercase tracking-tighter text-white mb-16 text-center">
            Questions I already expect
          </h2>

          <div className="grid md:grid-cols-2 gap-x-16 gap-y-12">
            {[
              { q: "Can I try it out yet?", a: "Not yet. I'm building the core right now. If you sign up, you'll be among the first to see it when it's ready." },
              { q: "Is this overkill for me?", a: "The effort for you is zero — the encryption runs automatically in the background. You won't notice it, except that nobody else can get to your data." },
              { q: "What if I forget my password?", a: "You get 24 secret words when you start — your personal backup key. If you lose them, I can't help you either. That's the price of real privacy: no master key, for anyone. Even me." },
              { q: "Does it work with my DAW?", a: "Right now, you upload manually. Direct DAW integration is planned and will come to early users first." }
            ].map((faq, idx) => (
              <div key={idx}>
                <h3 className="font-display text-xl uppercase tracking-tight text-white mb-4">
                  {faq.q}
                </h3>
                <p className="text-white/50 leading-relaxed text-base font-sans">
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
