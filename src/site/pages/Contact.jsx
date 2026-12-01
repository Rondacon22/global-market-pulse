import { useRef, useState } from 'react';
import { CheckCircle2, Clock, MessageSquare, LifeBuoy, ArrowRight } from 'lucide-react';
import { Link } from '../router';
import { PageHero, postServer } from '../ui';
import { ChatOnWhatsApp } from '../../whatsapp/WhatsApp';
import { whatsappEnabled } from '../../whatsapp/whatsapp';

const TOPICS = ['General question', 'Using the dashboard', 'Data & methodology', 'Partnership', 'Bug report', 'Other'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate(v) {
  const e = {};
  if (v.name.trim().length < 2) e.name = 'Please enter your name.';
  if (!EMAIL.test(v.email.trim())) e.email = 'Please enter a valid email address, like name@example.com.';
  if (v.message.trim().length < 10) e.message = 'Please write a message of at least 10 characters.';
  return e;
}

function Field({ id, label, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="s-label">{label}</label>
      {hint && <p id={`${id}-hint`} className="-mt-1 mb-2 text-sm text-slate">{hint}</p>}
      {children}
      {error && <p id={`${id}-err`} className="mt-2 text-sm font-medium text-[#B91C1C]">{error}</p>}
    </div>
  );
}

export default function Contact() {
  const [v, setV] = useState({ name: '', email: '', topic: TOPICS[0], message: '', website: '' });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ state: 'idle', error: '' });
  const formRef = useRef(null);
  const set = (k) => (e) => { setV((x) => ({ ...x, [k]: e.target.value })); if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined })); };
  const describe = (k, hint) => [hint && `${k}-hint`, errors[k] && `${k}-err`].filter(Boolean).join(' ') || undefined;

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate(v);
    setErrors(errs);
    if (Object.keys(errs).length) {
      formRef.current?.querySelector(`#${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setStatus({ state: 'sending', error: '' });
    const r = await postServer('/api/contact', { ...v, name: v.name.trim(), email: v.email.trim(), message: v.message.trim() });
    if (r.ok) setStatus({ state: 'sent', error: '' });
    else {
      setErrors(r.fields || {});
      setStatus({ state: 'error', error: r.error });
    }
  };

  return (
    <>
      <PageHero crumb="Contact" eyebrow="Contact" title="Send us a message." intro="Questions, feedback, a bug or an idea for a partnership: write to us and we’ll reply by email." />
      <section className="s-section bg-white">
        <div className="s-container grid grid-cols-12 gap-y-12 lg:gap-x-16">
          <div className="col-span-12 lg:col-span-7">
            {status.state === 'sent' ? (
              <div className="rounded-2xl bg-mist p-8 ring-1 ring-stone sm:p-12" role="status">
                <CheckCircle2 size={40} className="text-[#15803D]" aria-hidden="true" />
                <h2 className="s-h3 mt-6 text-ink">Thank you, {v.name.trim().split(' ')[0]}. Your message is on its way.</h2>
                <p className="s-body mt-4 text-lg">We’ll reply to <b className="text-ink">{v.email.trim()}</b>, usually within two working days.</p>
                <div className="mt-8 flex flex-col gap-4 sm:flex-row">
                  <Link to="/app" className="s-btn s-btn-primary">Back to the dashboard <ArrowRight size={18} aria-hidden="true" /></Link>
                  <ChatOnWhatsApp variant="outline" showNote={false} label="Follow up on WhatsApp" message={`Hi, I just sent a message through the contact form about “${v.topic}”.`} source="site/contact:sent" className="text-ink" />
                  <button type="button" className="s-btn s-btn-ghost" onClick={() => { setV({ name: '', email: '', topic: TOPICS[0], message: '', website: '' }); setStatus({ state: 'idle', error: '' }); }}>Send another message</button>
                </div>
              </div>
            ) : (
              <form ref={formRef} onSubmit={submit} noValidate className="space-y-6" aria-labelledby="form-title">
                <h2 id="form-title" className="s-h3 text-ink">Your message</h2>
                <p className="text-sm text-slate">All fields are required.</p>
                {status.state === 'error' && <div role="alert" className="rounded-lg border-l-4 border-[#B91C1C] bg-[#FEF2F2] p-4 text-[15px] text-[#7F1D1D]">{status.error}</div>}
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <Field id="name" label="Name" error={errors.name}>
                    <input id="name" className="s-input" autoComplete="name" value={v.name} onChange={set('name')} aria-invalid={errors.name ? 'true' : undefined} aria-describedby={describe('name')} required />
                  </Field>
                  <Field id="email" label="Email" error={errors.email}>
                    <input id="email" type="email" className="s-input" autoComplete="email" inputMode="email" value={v.email} onChange={set('email')} aria-invalid={errors.email ? 'true' : undefined} aria-describedby={describe('email')} required />
                  </Field>
                </div>
                <Field id="topic" label="Topic">
                  <select id="topic" className="s-input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2220%22 height=%2220%22 fill=%22none%22 stroke=%22%23475569%22 stroke-width=%222%22><path d=%22M5 8l5 5 5-5%22/></svg>')] bg-[right_16px_center] bg-no-repeat pr-12" value={v.topic} onChange={set('topic')}>
                    {TOPICS.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </Field>
                <Field id="message" label="Message" error={errors.message} hint="What would you like to ask or tell us?">
                  <textarea id="message" rows={6} className="s-input h-auto py-3" value={v.message} onChange={set('message')} aria-invalid={errors.message ? 'true' : undefined} aria-describedby={describe('message', true)} maxLength={5000} required />
                </Field>
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="website">Website</label>
                  <input id="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={set('website')} />
                </div>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <button type="submit" className="s-btn s-btn-primary" disabled={status.state === 'sending'}>{status.state === 'sending' ? 'Sending…' : 'Send message'}</button>
                  <p className="text-sm text-slate">We only use your details to reply. See <Link to="/about#privacy" className="s-link font-medium">privacy</Link>.</p>
                </div>
              </form>
            )}
          </div>
          <aside className="col-span-12 space-y-6 lg:col-span-4 lg:col-start-9" aria-label="Before you write">
            {whatsappEnabled() && (
              <div className="rounded-2xl bg-[#ECFDF3] p-6 ring-1 ring-[#A7F3C4]">
                <h2 className="font-semibold text-ink">Prefer WhatsApp?</h2>
                <p className="s-body mt-1">Message us directly. Our assistant answers right away, and a person replies during business hours.</p>
                <ChatOnWhatsApp className="mt-4 text-slate" message="Hi Global Market Pulse, I’d like to get in touch." source="site/contact:aside" />
              </div>
            )}
            {[
              { icon: Clock, title: 'Reply time', text: 'Usually within two working days.' },
              { icon: LifeBuoy, title: 'Need help right now?', text: 'Open the dashboard and press Ask AI. It knows where everything is.', to: '/app', link: 'Open the dashboard' },
              { icon: MessageSquare, title: 'Common questions', text: 'Data, cost, privacy and phone alerts are covered in the FAQ.', to: '/about#faq', link: 'Read the FAQ' },
            ].map((b) => (
              <div key={b.title} className="rounded-2xl bg-mist p-6 ring-1 ring-stone">
                <b.icon size={22} className="text-link" aria-hidden="true" />
                <h2 className="mt-4 font-semibold text-ink">{b.title}</h2>
                <p className="s-body mt-1">{b.text}</p>
                {b.to && <Link to={b.to} className="s-link mt-4 inline-block text-[15px]">{b.link}</Link>}
              </div>
            ))}
          </aside>
        </div>
      </section>
    </>
  );
}
