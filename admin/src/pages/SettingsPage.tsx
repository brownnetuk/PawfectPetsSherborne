import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { API_URL } from '../api/client';
import * as api from '../api/client';
import { useAuth } from '../auth/AuthContext';
import BankAccountModal from '../components/BankAccountModal';
import ChecklistsCard from '../components/ChecklistsCard';
import DateInput from '../components/DateInput';
import { TimeReadout } from '../components/DateTimeReadout';
import FormBuilder from '../components/FormBuilder';
import FormsListCard from '../components/FormsListCard';
import ActionsMenu from '../components/ActionsMenu';
import Modal from '../components/Modal';
import NamedListCard from '../components/NamedListCard';
import PdfTemplateDesigner from '../components/PdfTemplateDesigner';
import PreBoardingSettingsTab from '../components/PreBoardingSettingsTab';
import RecycleBinTab from '../components/RecycleBinTab';
import RegistrationPdfsCard from '../components/RegistrationPdfsCard';
import RichTextEditor from '../components/RichTextEditor';
import { BOOKING_PLACEHOLDERS } from '../utils/bookingPlaceholders';
import type { RichTextEditorHandle } from '../components/RichTextEditor';
import ViewBankAccountModal from '../components/ViewBankAccountModal';
import { PencilIcon, TrashIcon } from '../components/icons';
import SortableTh from '../components/SortableTh';
import { bankAccountTypeLabel } from '../utils/bankAccountType';
import { buildItemsTableHtml, escapeHtml, interpolateBody, interpolateSubject } from '../utils/emailTemplate';
import { PERMISSION_CATALOG } from '../utils/permissionCatalog';
import { useCollapsibleCards } from '../utils/useCollapsibleCards';
import { AVAILABILITY_LABELS } from '../utils/productAvailability';
import { downloadProductsCsv, parseProductsCsv } from '../utils/productsCsv';
import type { ParsedProductsCsv } from '../utils/productsCsv';
import { VISIT_DURATIONS, visitMappingKey } from '../utils/visitPlan';
import type {
  AnnualLeave,
  BankAccount,
  BankHoliday,
  BoardingWorkflowSettings,
  BusinessInfo,
  Customer,
  EmailGroup,
  EmailSettings,
  EmailTemplate,
  EmailTrigger,
  FormRecord,
  InvoiceTerm,
  PaymentMethod,
  Product,
  ProductAvailability,
  Role,
  Staff,
  VetPractice,
  VisitMapping,
} from '../types';

// Settings > Help is a large, static guide, so it only loads when opened.
const HelpTab = lazy(() => import('../help/HelpTab'));

const INTAKE_URL = import.meta.env.VITE_INTAKE_URL ?? 'http://localhost:5173';

type Tab =
  | 'business'
  | 'staff'
  | 'email'
  | 'templates'
  | 'invoices'
  | 'bookings'
  | 'boarding'
  | 'preBoarding'
  | 'forms'
  | 'financial'
  | 'notifications'
  | 'recycleBin'
  | 'help';

const TAB_LABELS: Record<Tab, string> = {
  business: 'Business Info',
  staff: 'Staff',
  email: 'Email',
  templates: 'Email Templates',
  invoices: 'Invoice/Quotes',
  bookings: 'Bookings',
  boarding: 'Boarding',
  preBoarding: 'Pre-Boarding',
  forms: 'Forms',
  financial: 'Finance',
  notifications: 'Notifications',
  recycleBin: 'Recycle Bin',
  help: 'Help',
};

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>('business');
  const containerRef = useRef<HTMLDivElement>(null);
  useCollapsibleCards(containerRef);

  return (
    <div ref={containerRef}>
      <div className="page-header">
        <h1>Settings</h1>
      </div>

      <div className="tabs">
        {(['business', 'staff', 'email', 'templates', 'invoices', 'bookings', 'boarding', 'preBoarding', 'forms', 'financial', 'notifications', 'recycleBin', 'help'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {tab === 'business' && <BusinessInfoTab />}
      {tab === 'staff' && <StaffTab />}
      {tab === 'email' && <EmailTab />}
      {tab === 'templates' && <EmailTemplatesTab />}
      {tab === 'invoices' && <InvoicesSettingsTab />}
      {tab === 'bookings' && <BookingsSettingsTab />}
      {tab === 'boarding' && <BoardingSettingsTab />}
      {tab === 'preBoarding' && <PreBoardingSettingsTab />}
      {tab === 'forms' && <FormsTab />}
      {tab === 'financial' && <FinancialTab />}
      {tab === 'notifications' && <NotificationsSettingsTab />}
      {tab === 'recycleBin' && <RecycleBinTab />}
      {tab === 'help' && (
        <Suspense fallback={<p className="muted">Loading help…</p>}>
          <HelpTab />
        </Suspense>
      )}
    </div>
  );
}

function FormsTab() {
  const [editing, setEditing] = useState<FormRecord | null | 'new'>(null);

  if (editing) {
    return (
      <FormBuilder
        form={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={() => setEditing(null)}
      />
    );
  }

  return (
    <>
      <FormsListCard onEdit={(form) => setEditing(form ?? 'new')} />
      <RegistrationPdfsCard />
    </>
  );
}

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_TERMS_BYTES = 5 * 1024 * 1024;

function BusinessInfoTab() {
  const [info, setInfo] = useState<BusinessInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [town, setTown] = useState('');
  const [postcode, setPostcode] = useState('');
  const [telephone, setTelephone] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [logoImage, setLogoImage] = useState('');
  const [logoError, setLogoError] = useState<string | null>(null);

  // termsFile is null until staff pick a new .docx this session -- the client
  // only ever has the already-parsed HTML after loading, never the original
  // file, so there's nothing to resend on an unrelated save unless a new file
  // was chosen. '' (set by Remove) explicitly clears the stored terms.
  const [termsFileName, setTermsFileName] = useState('');
  const [termsFile, setTermsFile] = useState<string | null>(null);
  const [termsVersion, setTermsVersion] = useState('');
  const [termsDocumentDate, setTermsDocumentDate] = useState('');
  const [termsError, setTermsError] = useState<string | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [emergencyVetAuthorisationText, setEmergencyVetAuthorisationText] = useState('');
  const [vetAuthSaving, setVetAuthSaving] = useState(false);
  const [vetAuthError, setVetAuthError] = useState<string | null>(null);
  const [vetAuthSaved, setVetAuthSaved] = useState(false);

  const [offLeadConsentText, setOffLeadConsentText] = useState('');
  const [offLeadSaving, setOffLeadSaving] = useState(false);
  const [offLeadError, setOffLeadError] = useState<string | null>(null);
  const [offLeadSaved, setOffLeadSaved] = useState(false);

  const [declarationText, setDeclarationText] = useState('');
  const [declarationSaving, setDeclarationSaving] = useState(false);
  const [declarationError, setDeclarationError] = useState<string | null>(null);
  const [declarationSaved, setDeclarationSaved] = useState(false);

  const [depositPercentage, setDepositPercentage] = useState(20);
  const [depositSaving, setDepositSaving] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [depositSaved, setDepositSaved] = useState(false);

  const [trustedIps, setTrustedIps] = useState<string[]>([]);
  const [newTrustedIp, setNewTrustedIp] = useState('');
  const [myIp, setMyIp] = useState<string | null>(null);
  const [trustedIpsSaving, setTrustedIpsSaving] = useState(false);
  const [trustedIpsError, setTrustedIpsError] = useState<string | null>(null);
  const [trustedIpsSaved, setTrustedIpsSaved] = useState(false);

  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [qrCodeUrlSaving, setQrCodeUrlSaving] = useState(false);
  const [qrCodeUrlError, setQrCodeUrlError] = useState<string | null>(null);
  const [qrCodeUrlSaved, setQrCodeUrlSaved] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [termsSaving, setTermsSaving] = useState(false);
  const [termsSaved, setTermsSaved] = useState(false);

  function refresh() {
    api
      .getBusinessInfo()
      .then((i) => {
        setInfo(i);
        setName(i.name);
        setAddress(i.address);
        setTown(i.town);
        setPostcode(i.postcode);
        setTelephone(i.telephone);
        setEmail(i.email);
        setWebsite(i.website);
        setLogoImage(i.logoImage);
        setTermsFileName(i.termsFileName);
        setTermsFile(null);
        setTermsVersion(i.termsVersion);
        setTermsDocumentDate(i.termsDocumentDate);
        setEmergencyVetAuthorisationText(i.emergencyVetAuthorisationText);
        setOffLeadConsentText(i.offLeadConsentText);
        setDeclarationText(i.declarationText);
        setDepositPercentage(i.depositPercentage);
        setTrustedIps(i.trustedIps);
        setQrCodeUrl(i.qrCodeUrl);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load business info'));
  }
  useEffect(refresh, []);
  useEffect(() => {
    api.getMyIp().then((r) => setMyIp(r.ip)).catch(() => {});
  }, []);

  function addTrustedIp(ip: string) {
    const trimmed = ip.trim();
    if (!trimmed || trustedIps.includes(trimmed)) return;
    setTrustedIps([...trustedIps, trimmed]);
    setNewTrustedIp('');
  }

  function removeTrustedIp(ip: string) {
    setTrustedIps(trustedIps.filter((existing) => existing !== ip));
  }

  async function handleSaveTrustedIps(e: React.FormEvent) {
    e.preventDefault();
    setTrustedIpsSaving(true);
    setTrustedIpsError(null);
    setTrustedIpsSaved(false);
    try {
      await api.updateBusinessInfo({ trustedIps });
      setTrustedIpsSaved(true);
      refresh();
    } catch (err) {
      setTrustedIpsError(err instanceof Error ? err.message : 'Failed to save trusted IPs');
    } finally {
      setTrustedIpsSaving(false);
    }
  }

  function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError('That image is too large — please use one under 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setLogoImage(reader.result as string);
    reader.onerror = () => setLogoError('Failed to read that file.');
    reader.readAsDataURL(file);
  }

  function handleTermsFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setTermsError(null);
    if (!file.name.toLowerCase().endsWith('.docx')) {
      setTermsError('Please choose a .docx file.');
      return;
    }
    if (file.size > MAX_TERMS_BYTES) {
      setTermsError('That file is too large — please use one under 5MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setTermsFile(reader.result as string);
      setTermsFileName(file.name);
    };
    reader.onerror = () => setTermsError('Failed to read that file.');
    reader.readAsDataURL(file);
  }

  function handleRemoveTerms() {
    setTermsFile('');
    setTermsFileName('');
    setTermsError(null);
  }

  async function handlePreviewTerms() {
    setTermsError(null);
    if (termsFile) {
      setPreviewLoading(true);
      try {
        const { html } = await api.previewTerms(termsFile);
        setPreviewHtml(html);
      } catch (err) {
        setTermsError(err instanceof Error ? err.message : 'Failed to preview that file');
      } finally {
        setPreviewLoading(false);
      }
    } else {
      setPreviewHtml(info?.termsHtml ?? '');
    }
  }

  async function handleDownloadTerms() {
    setTermsError(null);
    try {
      const { blob, filename } = await api.downloadTermsFile();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setTermsError(err instanceof Error ? err.message : 'Failed to download that file');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBusinessInfo({ name, address, town, postcode, telephone, email, website, logoImage });
      setSaved(true);
      refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save business info');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTerms(e: React.FormEvent) {
    e.preventDefault();
    setTermsSaving(true);
    setTermsError(null);
    setTermsSaved(false);
    try {
      const patch: Record<string, unknown> = { termsVersion, termsDocumentDate };
      if (termsFile !== null) {
        patch.termsFile = termsFile;
        patch.termsFileName = termsFileName;
      }
      await api.updateBusinessInfo(patch);
      setTermsSaved(true);
      refresh();
    } catch (err) {
      setTermsError(err instanceof Error ? err.message : 'Failed to save terms and conditions');
    } finally {
      setTermsSaving(false);
    }
  }

  async function handleSaveVetAuth(e: React.FormEvent) {
    e.preventDefault();
    setVetAuthSaving(true);
    setVetAuthError(null);
    setVetAuthSaved(false);
    try {
      await api.updateBusinessInfo({ emergencyVetAuthorisationText });
      setVetAuthSaved(true);
      refresh();
    } catch (err) {
      setVetAuthError(err instanceof Error ? err.message : 'Failed to save this wording');
    } finally {
      setVetAuthSaving(false);
    }
  }

  async function handleSaveOffLead(e: React.FormEvent) {
    e.preventDefault();
    setOffLeadSaving(true);
    setOffLeadError(null);
    setOffLeadSaved(false);
    try {
      await api.updateBusinessInfo({ offLeadConsentText });
      setOffLeadSaved(true);
      refresh();
    } catch (err) {
      setOffLeadError(err instanceof Error ? err.message : 'Failed to save this wording');
    } finally {
      setOffLeadSaving(false);
    }
  }

  async function handleSaveDeclaration(e: React.FormEvent) {
    e.preventDefault();
    setDeclarationSaving(true);
    setDeclarationError(null);
    setDeclarationSaved(false);
    try {
      await api.updateBusinessInfo({ declarationText });
      setDeclarationSaved(true);
      refresh();
    } catch (err) {
      setDeclarationError(err instanceof Error ? err.message : 'Failed to save this wording');
    } finally {
      setDeclarationSaving(false);
    }
  }

  async function handleSaveDeposit(e: React.FormEvent) {
    e.preventDefault();
    setDepositSaving(true);
    setDepositError(null);
    setDepositSaved(false);
    try {
      await api.updateBusinessInfo({ depositPercentage });
      setDepositSaved(true);
      refresh();
    } catch (err) {
      setDepositError(err instanceof Error ? err.message : 'Failed to save the deposit percentage');
    } finally {
      setDepositSaving(false);
    }
  }

  async function handleSaveQrCodeUrl(e: React.FormEvent) {
    e.preventDefault();
    setQrCodeUrlSaving(true);
    setQrCodeUrlError(null);
    setQrCodeUrlSaved(false);
    try {
      await api.updateBusinessInfo({ qrCodeUrl });
      setQrCodeUrlSaved(true);
      refresh();
    } catch (err) {
      setQrCodeUrlError(err instanceof Error ? err.message : 'Failed to save the QR code URL');
    } finally {
      setQrCodeUrlSaving(false);
    }
  }

  if (error) return <div className="error-banner">{error}</div>;
  if (!info) return <div className="empty-state">Loading…</div>;

  return (
    <>
      <div className="card">
        <h2>Business details</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          Used to brand invoices, email templates, and other customer-facing documents generated by the app.
        </p>
        {saveError && <div className="error-banner">{saveError}</div>}
        <form onSubmit={handleSave}>
          <div className="field">
            <label>Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="PawfectPets Sherborne"
            />
          </div>
          <div className="field">
            <label>Address</label>
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Town</label>
              <input type="text" value={town} onChange={(e) => setTown(e.target.value)} placeholder="Sherborne" />
            </div>
            <div className="field">
              <label>Postcode</label>
              <input type="text" value={postcode} onChange={(e) => setPostcode(e.target.value)} />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Telephone</label>
              <input type="text" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
            </div>
            <div className="field">
              <label>Email</label>
              <input type="text" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Website</label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://pawfectpetssherborne.co.uk"
              />
            </div>
          </div>
          <div className="field">
            <label>Logo</label>
            {logoError && <div className="error-banner">{logoError}</div>}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {logoImage && (
                <img
                  src={logoImage}
                  alt="Business logo"
                  style={{
                    height: 56,
                    maxWidth: 160,
                    objectFit: 'contain',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    padding: 4,
                  }}
                />
              )}
              <input type="file" accept="image/*" onChange={handleLogoChange} />
              {logoImage && (
                <button type="button" className="btn-link" onClick={() => setLogoImage('')}>
                  Remove
                </button>
              )}
            </div>
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {saved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Trusted IPs</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          Restrict admin dashboard logins to these IP addresses. Leave empty to allow login from
          anywhere (the default). This only applies to logging in here on the admin app — not the
          mobile app, not staff who are already logged in, and not a break-glass account (Settings
          &gt; Staff).
        </p>
        {trustedIpsError && <div className="error-banner">{trustedIpsError}</div>}
        <form onSubmit={handleSaveTrustedIps}>
          {trustedIps.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
              {trustedIps.map((ip) => (
                <div
                  key={ip}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    padding: '6px 10px',
                  }}
                >
                  <span style={{ fontFamily: 'monospace', fontSize: '0.9rem' }}>{ip}</span>
                  <button type="button" className="btn-link" onClick={() => removeTrustedIp(ip)}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="field">
            <label>Add an IP address</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <input
                type="text"
                value={newTrustedIp}
                onChange={(e) => setNewTrustedIp(e.target.value)}
                placeholder="e.g. 81.2.69.142"
                style={{ maxWidth: 220 }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => addTrustedIp(newTrustedIp)}
                disabled={!newTrustedIp.trim()}
              >
                Add
              </button>
              {myIp && !trustedIps.includes(myIp) && (
                <button type="button" className="btn-link" onClick={() => addTrustedIp(myIp)}>
                  Add my current IP ({myIp})
                </button>
              )}
            </div>
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={trustedIpsSaving}>
              {trustedIpsSaving ? 'Saving…' : 'Save changes'}
            </button>
            {trustedIpsSaved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Terms and Conditions</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          Shown to customers on the intake form's agreement step, and in the customer PDF export.
        </p>
        {termsError && <div className="error-banner">{termsError}</div>}
        <form onSubmit={handleSaveTerms}>
          <div className="field">
            <label>Upload .docx</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <input type="file" accept=".docx" onChange={handleTermsFileChange} />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handlePreviewTerms}
                disabled={!termsFileName || previewLoading}
              >
                {previewLoading ? 'Loading…' : 'Preview'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleDownloadTerms}
                disabled={!info.termsFileName}
              >
                Download
              </button>
              {termsFileName && (
                <button type="button" className="btn-link" onClick={handleRemoveTerms}>
                  Remove
                </button>
              )}
            </div>
            <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
              {termsFileName ? `Uploaded: ${termsFileName}` : 'No terms uploaded yet.'} Upload a .docx to replace it.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <div className="field" style={{ flex: 1, minWidth: 160 }}>
              <label>Version</label>
              <input type="text" value={termsVersion} onChange={(e) => setTermsVersion(e.target.value)} placeholder="e.g. v2.1" />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 160 }}>
              <label>Document date</label>
              <input type="text" value={termsDocumentDate} onChange={(e) => setTermsDocumentDate(e.target.value)} placeholder="e.g. 1 January 2026" />
            </div>
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={termsSaving}>
              {termsSaving ? 'Saving…' : 'Save changes'}
            </button>
            {termsSaved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>

        {previewHtml !== null && (
          <TermsPreviewModal html={previewHtml} onClose={() => setPreviewHtml(null)} />
        )}
      </div>

      <div className="card">
        <h2>Alternative Vet Care Authorisation</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          Shown to customers on the intake form's Emergency Vet step, above the typed-name and
          signature fields.
        </p>
        {vetAuthError && <div className="error-banner">{vetAuthError}</div>}
        <form onSubmit={handleSaveVetAuth}>
          <div className="field">
            <label>Authorisation wording</label>
            <textarea
              value={emergencyVetAuthorisationText}
              onChange={(e) => setEmergencyVetAuthorisationText(e.target.value)}
              rows={4}
            />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={vetAuthSaving}>
              {vetAuthSaving ? 'Saving…' : 'Save changes'}
            </button>
            {vetAuthSaved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      </div>

      <VetPracticesCard />

      <div className="card">
        <h2>Off-Lead Consent</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          Shown to customers on the intake form's Pet details step (dogs only), above the
          signature field, and in the customer PDF export. Use <code>{'{{petName}}'}</code> to
          insert the pet's name.
        </p>
        {offLeadError && <div className="error-banner">{offLeadError}</div>}
        <form onSubmit={handleSaveOffLead}>
          <div className="field">
            <label>Consent wording</label>
            <textarea
              value={offLeadConsentText}
              onChange={(e) => setOffLeadConsentText(e.target.value)}
              rows={4}
            />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={offLeadSaving}>
              {offLeadSaving ? 'Saving…' : 'Save changes'}
            </button>
            {offLeadSaved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Declaration</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          Shown to customers on the intake form's Client agreement step, below the terms and
          conditions but above the typed-name and signature fields. This text is part of what the
          signature covers, and also appears in the customer PDF export.
        </p>
        {declarationError && <div className="error-banner">{declarationError}</div>}
        <form onSubmit={handleSaveDeclaration}>
          <div className="field">
            <label>Declaration wording</label>
            <textarea
              value={declarationText}
              onChange={(e) => setDeclarationText(e.target.value)}
              rows={4}
            />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={declarationSaving}>
              {declarationSaving ? 'Saving…' : 'Save changes'}
            </button>
            {declarationSaved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Deposit</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          The percentage of an invoice's total used to calculate the amount when staff use the
          "Request Deposit" action on an invoice.
        </p>
        {depositError && <div className="error-banner">{depositError}</div>}
        <form onSubmit={handleSaveDeposit}>
          <div className="field" style={{ maxWidth: 160 }}>
            <label>Deposit percentage</label>
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={depositPercentage}
              onChange={(e) => setDepositPercentage(Number(e.target.value))}
            />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={depositSaving}>
              {depositSaving ? 'Saving…' : 'Save changes'}
            </button>
            {depositSaved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <h2>QR Code URL</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          The URL encoded in the QR code shown when staff click their avatar in the top bar, used to
          connect the mobile app to a server. Defaults to this admin's own API address ({API_URL}) --
          only set this if you need the QR code to point somewhere else.
        </p>
        {qrCodeUrlError && <div className="error-banner">{qrCodeUrlError}</div>}
        <form onSubmit={handleSaveQrCodeUrl}>
          <div className="field">
            <label>QR Code URL</label>
            <input
              type="text"
              value={qrCodeUrl}
              onChange={(e) => setQrCodeUrl(e.target.value)}
              placeholder={API_URL}
            />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={qrCodeUrlSaving}>
              {qrCodeUrlSaving ? 'Saving…' : 'Save changes'}
            </button>
            {qrCodeUrlSaved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      </div>

      <DocumentNumberingCard />
    </>
  );
}

function TermsPreviewModal({ html, onClose }: { html: string; onClose: () => void }) {
  return (
    <Modal title="Preview terms and conditions" onClose={onClose} wide>
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginTop: -6 }}>
        This is how it will appear to customers on the intake form's agreement step.
      </p>
      <div
        style={{
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: '14px 16px',
          maxHeight: 420,
          overflowY: 'auto',
          background: '#fafbfb',
          fontSize: '0.88rem',
        }}
        dangerouslySetInnerHTML={{
          __html: html || '<em style="color:var(--muted)">No content extracted from that file.</em>',
        }}
      />
      <div className="modal-actions">
        <button className="btn btn-primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}

// Bespoke rather than a NamedListCard (which only handles plain { name }
// items) because a vet practice carries a full address/phone/email --
// same reasoning as PaymentMethodsCard/BankAccountsCard above. Staff-managed
// here; the intake form's Vet Practice step (frontend, public) lists these
// via GET /vet-practices and copies a selected one's fields into the form.
function VetPracticesCard() {
  const [practices, setPractices] = useState<VetPractice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<VetPractice | null>(null);
  const [deleting, setDeleting] = useState<VetPractice | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function refresh() {
    api
      .listVetPractices()
      .then(setPractices)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load vet practices'));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteVetPractice(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this vet practice');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Vet Practices</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Selectable on the intake form's Vet Practice step, pre-filling that customer's emergency
            vet details.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          New Vet
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!practices || practices.length === 0 ? (
        <div className="empty-state">{practices === null ? 'Loading…' : 'No vet practices added yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Practice Name</th>
              <th>Town</th>
              <th>Postcode</th>
              <th>Telephone</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {practices.map((v) => (
              <tr key={v._id} onClick={() => setEditing(v)}>
                <td>{v.practiceName}</td>
                <td>{v.town}</td>
                <td>{v.postcode}</td>
                <td>{v.telephone}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(v)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(v)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(showNew || editing) && (
        <VetPracticeModal
          practice={editing}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
          }}
          onSaved={() => {
            setShowNew(false);
            setEditing(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete vet practice?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes <strong>{deleting.practiceName}</strong> from the list. It won't
            affect any customer who already has these details saved.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// Same field set as the intake form's EmergencyVetStep (frontend/src/intake/
// steps/EmergencyVetStep.tsx), minus the per-customer authorisation
// signature -- this is a reusable library entry, not a signed record.
function VetPracticeModal({
  practice,
  onClose,
  onSaved,
}: {
  practice: VetPractice | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [practiceName, setPracticeName] = useState(practice?.practiceName ?? '');
  const [address1, setAddress1] = useState(practice?.address1 ?? '');
  const [address2, setAddress2] = useState(practice?.address2 ?? '');
  const [town, setTown] = useState(practice?.town ?? '');
  const [county, setCounty] = useState(practice?.county ?? '');
  const [postcode, setPostcode] = useState(practice?.postcode ?? '');
  const [telephone, setTelephone] = useState(practice?.telephone ?? '');
  const [email, setEmail] = useState(practice?.email ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const input = {
        practiceName,
        address1,
        address2: address2 || undefined,
        town,
        county: county || undefined,
        postcode,
        telephone,
        email: email || undefined,
      };
      if (practice) {
        await api.updateVetPractice(practice._id, input);
      } else {
        await api.createVetPractice(input);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save this vet practice');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={practice ? 'Edit vet practice' : 'New Vet'} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Practice Name</label>
          <input
            type="text"
            value={practiceName}
            onChange={(e) => setPracticeName(e.target.value)}
            required
            autoFocus
          />
        </div>
        <div className="field">
          <label>First line of address</label>
          <input type="text" value={address1} onChange={(e) => setAddress1(e.target.value)} required />
        </div>
        <div className="field">
          <label>Second line of address</label>
          <input type="text" value={address2} onChange={(e) => setAddress2(e.target.value)} />
        </div>
        <div className="field-row">
          <div className="field">
            <label>Town</label>
            <input type="text" value={town} onChange={(e) => setTown(e.target.value)} required />
          </div>
          <div className="field">
            <label>County</label>
            <input type="text" value={county} onChange={(e) => setCounty(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Postcode</label>
          <input type="text" value={postcode} onChange={(e) => setPostcode(e.target.value)} required />
        </div>
        <div className="field-row">
          <div className="field">
            <label>Telephone</label>
            <input type="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} required />
          </div>
          <div className="field">
            <label>Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : practice ? 'Save changes' : 'Create vet'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function StaffTab() {
  const { staff: currentStaff } = useAuth();
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
  const [deletingStaff, setDeletingStaff] = useState<Staff | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  function refresh() {
    api.listStaff().then(setStaff).catch((err) => setError(err.message));
  }
  function refreshRoles() {
    api.listRoles().then(setRoles).catch(() => {});
  }
  useEffect(refresh, []);
  useEffect(refreshRoles, []);

  async function handleDelete() {
    if (!deletingStaff) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteStaff(deletingStaff.id);
      setDeletingStaff(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete staff account');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          New staff account
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}

      <div className="card" style={{ padding: 0 }}>
        {!staff || staff.length === 0 ? (
          <div className="empty-state">{staff === null ? 'Loading…' : 'No staff accounts yet.'}</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Username</th>
                <th>Email</th>
                <th>Role</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => {
                const isSelf = s.id === currentStaff?.id;
                return (
                  <tr key={s.id} onClick={() => setEditingStaff(s)}>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                        <span>
                          {s.name}
                          {isSelf && <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}> (you)</span>}
                        </span>
                        {(s.isBreakGlass || s.locked) && (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {s.isBreakGlass && (
                              <span
                                title="Bypasses the Trusted IPs restriction"
                                style={{
                                  whiteSpace: 'nowrap',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  color: 'var(--accent-dark)',
                                  border: '1px solid var(--accent)',
                                  borderRadius: 4,
                                  padding: '1px 6px',
                                }}
                              >
                                Break-glass
                              </span>
                            )}
                            {s.locked && (
                              <span
                                title="Can't log in, and any existing session is blocked immediately"
                                style={{
                                  whiteSpace: 'nowrap',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  color: 'var(--error)',
                                  border: '1px solid #eecabf',
                                  borderRadius: 4,
                                  padding: '1px 6px',
                                }}
                              >
                                Locked
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td>{s.username}</td>
                    <td>{s.email}</td>
                    <td>{s.role?.name ?? 'Full access'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button
                        className="icon-btn icon-btn-danger"
                        title={isSelf ? "You can't delete your own account while signed in" : 'Delete'}
                        disabled={isSelf}
                        style={isSelf ? { opacity: 0.35, cursor: 'not-allowed' } : undefined}
                        onClick={() => setDeletingStaff(s)}
                      >
                        <TrashIcon />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <RolesCard roles={roles} onChanged={refreshRoles} />

      {showNew && (
        <NewStaffModal
          roles={roles}
          onClose={() => setShowNew(false)}
          onCreated={() => {
            setShowNew(false);
            refresh();
          }}
        />
      )}

      {editingStaff && (
        <EditStaffModal
          staff={editingStaff}
          roles={roles}
          isSelf={editingStaff.id === currentStaff?.id}
          onClose={() => setEditingStaff(null)}
          onSaved={() => {
            setEditingStaff(null);
            refresh();
          }}
        />
      )}

      {deletingStaff && (
        <Modal title="Delete staff account?" onClose={() => setDeletingStaff(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes <strong>{deletingStaff.name}</strong>'s ability to log in. Any active session of
            theirs stays valid until their token expires.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeletingStaff(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete account'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function NewStaffModal({
  roles,
  onClose,
  onCreated,
}: {
  roles: Role[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isBreakGlass, setIsBreakGlass] = useState(false);
  const [role, setRole] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.registerStaff(name, username, email, password, isBreakGlass, role || undefined);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create staff account');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New staff account" onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </div>
        <div className="field">
          <label>Username</label>
          <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required />
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            This is what's used to log in.
          </div>
        </div>
        <div className="field">
          <label>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field">
          <label>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            At least 8 characters.
          </div>
        </div>
        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
            <input
              type="checkbox"
              checked={isBreakGlass}
              onChange={(e) => setIsBreakGlass(e.target.checked)}
              style={{ width: 'auto' }}
            />
            Break-glass account
          </label>
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            Skips the Business Info &gt; Trusted IPs restriction — use this for one account you can
            still log into from anywhere if the trusted IP list is ever wrong or out of date.
          </div>
        </div>
        <div className="field">
          <label>Role</label>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">No role (full access)</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create account'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// Opened by clicking a row in the staff table. Handles name/username/email/
// break-glass/locked/role together; password change is deliberately a
// separate, focused action (ChangePasswordModal below) rather than one more
// field in this form, same reasoning as ViewBankAccountModal's opening
// balance living in its own SetOpeningBalanceModal.
function EditStaffModal({
  staff,
  roles,
  isSelf,
  onClose,
  onSaved,
}: {
  staff: Staff;
  roles: Role[];
  isSelf: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(staff.name);
  const [username, setUsername] = useState(staff.username);
  const [email, setEmail] = useState(staff.email);
  const [isBreakGlass, setIsBreakGlass] = useState(staff.isBreakGlass);
  const [locked, setLocked] = useState(staff.locked);
  const [role, setRole] = useState(staff.role?.id ?? '');
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.updateStaff(staff.id, { name, username, email, isBreakGlass, locked, role: role || null });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save this account');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Edit staff account" onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </div>
        <div className="field">
          <label>Username</label>
          <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required />
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            This is what's used to log in.
          </div>
        </div>
        <div className="field">
          <label>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field">
          <label>Role</label>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">No role (full access)</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
            <input
              type="checkbox"
              checked={isBreakGlass}
              onChange={(e) => setIsBreakGlass(e.target.checked)}
              style={{ width: 'auto' }}
            />
            Break-glass account
          </label>
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            Skips the Business Info &gt; Trusted IPs restriction, and always has full access regardless
            of role.
          </div>
        </div>
        <div className="field">
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 400,
              opacity: isSelf ? 0.5 : 1,
            }}
            title={isSelf ? "You can't lock your own account while signed in" : undefined}
          >
            <input
              type="checkbox"
              checked={locked}
              disabled={isSelf}
              onChange={(e) => setLocked(e.target.checked)}
              style={{ width: 'auto' }}
            />
            Locked
          </label>
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            Blocks logging in, and blocks every request immediately even from an existing session.
          </div>
        </div>
        <div className="field">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowChangePassword(true)}>
            Change password
          </button>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>

      {showChangePassword && (
        <ChangePasswordModal staff={staff} onClose={() => setShowChangePassword(false)} />
      )}
    </Modal>
  );
}

function ChangePasswordModal({ staff, onClose }: { staff: Staff; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.changeStaffPassword(staff.id, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change this password');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Change password — ${staff.name}`} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      {done ? (
        <>
          <p>Password changed. This doesn't affect any session {staff.name} is already logged into.</p>
          <div className="modal-actions">
            <button className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>New password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
              autoFocus
            />
            <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
              At least 8 characters.
            </div>
          </div>
          <div className="field">
            <label>Confirm new password</label>
            <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={8} required />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving…' : 'Change password'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// Settings > Staff > Access Permissions -- roles are a named set of
// permission keys (see utils/permissionCatalog.ts), assigned to a staff
// member via the Edit staff account modal opened by clicking a row above.
// Not built on NamedListCard (which only handles a plain { name } item)
// since a role also carries its permissions array.
function RolesCard({ roles, onChanged }: { roles: Role[]; onChanged: () => void }) {
  const [editing, setEditing] = useState<Role | null | 'new'>(null);
  const [deleting, setDeleting] = useState<Role | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteRole(deleting.id);
      setDeleting(null);
      onChanged();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this role');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Access Permissions</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Roles are a named set of permissions, assigned to a staff member from the Role column
            above. An account with no role assigned keeps full access.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
          New role
        </button>
      </div>
      {roles.length === 0 ? (
        <div className="empty-state">No roles yet — every staff account has full access until one is created and assigned.</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Permissions</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td>
                <td>
                  {r.permissions.length === 0
                    ? '—'
                    : r.permissions.length === PERMISSION_CATALOG.length
                      ? 'All permissions'
                      : `${r.permissions.length} of ${PERMISSION_CATALOG.length}`}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(r)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(r)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {editing && (
        <RoleFormModal
          role={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete role?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes <strong>{deleting.name}</strong>. Any staff account it's assigned
            to would need reassigning first.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete role'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function RoleFormModal({
  role,
  onClose,
  onSaved,
}: {
  role: Role | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(role?.name ?? '');
  const [permissions, setPermissions] = useState<string[]>(role?.permissions ?? []);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function togglePermission(key: string) {
    setPermissions((current) => (current.includes(key) ? current.filter((p) => p !== key) : [...current, key]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const input = { name, permissions };
      if (role) await api.updateRole(role.id, input);
      else await api.createRole(input);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save this role');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={role ? 'Edit role' : 'New role'} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Front of house" required autoFocus />
        </div>
        <div className="field">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ marginBottom: 0 }}>Permissions</label>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn-link" onClick={() => setPermissions(PERMISSION_CATALOG.map((p) => p.key))}>
                Select all
              </button>
              <button type="button" className="btn-link" onClick={() => setPermissions([])}>
                Clear all
              </button>
            </div>
          </div>
          {PERMISSION_CATALOG.map((p) => (
            <label key={p.key} style={{ display: 'block', fontWeight: 400, marginTop: 8 }}>
              <input
                type="checkbox"
                checked={permissions.includes(p.key)}
                onChange={() => togglePermission(p.key)}
                style={{ marginRight: 8 }}
              />
              {p.label}
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginLeft: 24, marginTop: 2 }}>{p.hint}</div>
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : role ? 'Save changes' : 'Create role'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EmailTab() {
  const { staff: currentStaff } = useAuth();
  const [settings, setSettings] = useState<EmailSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [tenantId, setTenantId] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [fromAddress, setFromAddress] = useState('');
  const [fromName, setFromName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  function refresh() {
    api
      .getEmailSettings()
      .then((s) => {
        setSettings(s);
        setTenantId(s.tenantId);
        setClientId(s.clientId);
        setFromAddress(s.fromAddress);
        setFromName(s.fromName);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load email settings'));
  }
  useEffect(refresh, []);
  useEffect(() => {
    if (currentStaff?.email) setTestTo(currentStaff.email);
  }, [currentStaff]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateEmailSettings({
        tenantId: tenantId || undefined,
        clientId: clientId || undefined,
        fromAddress: fromAddress || undefined,
        fromName: fromName || undefined,
        clientSecret: clientSecret || undefined,
      });
      setClientSecret('');
      setSaved(true);
      refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save email settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      await api.sendTestEmail(testTo);
      setTestResult({ ok: true, message: `Test email sent to ${testTo}.` });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to send test email',
      });
    } finally {
      setTesting(false);
    }
  }

  if (error) return <div className="error-banner">{error}</div>;
  if (!settings) return <div className="empty-state">Loading…</div>;

  return (
    <div>
      <div className="card">
        <h2>Microsoft 365 connection</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          Used to send email from within the app via Microsoft Graph. Requires an Azure app
          registration with the <code>Mail.Send</code> application permission (admin consent
          granted) — see the admin README for setup steps.
        </p>
        {saveError && <div className="error-banner">{saveError}</div>}
        <form onSubmit={handleSave}>
          <div className="field-row">
            <div className="field">
              <label>Tenant ID</label>
              <input
                type="text"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                placeholder="00000000-0000-0000-0000-000000000000"
              />
            </div>
            <div className="field">
              <label>Client (application) ID</label>
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="00000000-0000-0000-0000-000000000000"
              />
            </div>
          </div>
          <div className="field">
            <label>Client secret</label>
            <input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder={settings.clientSecretConfigured ? 'Configured — leave blank to keep unchanged' : 'Not set'}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label>From address</label>
              <input
                type="email"
                value={fromAddress}
                onChange={(e) => setFromAddress(e.target.value)}
                placeholder="bookings@pawfectpetssherborne.co.uk"
              />
            </div>
            <div className="field">
              <label>From name</label>
              <input
                type="text"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="PawfectPets Sherborne"
              />
            </div>
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save settings'}
            </button>
            {saved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Send a test email</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
          Confirms the settings above actually work end-to-end.
        </p>
        {testResult && (
          <div
            className={testResult.ok ? undefined : 'error-banner'}
            style={
              testResult.ok
                ? {
                    background: 'var(--sage-badge)',
                    color: 'var(--brand-green)',
                    padding: '10px 14px',
                    borderRadius: 8,
                    marginBottom: 16,
                    fontSize: '0.88rem',
                    fontWeight: 500,
                  }
                : undefined
            }
          >
            {testResult.message}
          </div>
        )}
        <div className="field-row">
          <div className="field">
            <label>Send to</label>
            <input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
          </div>
        </div>
        <button className="btn btn-secondary" onClick={handleTest} disabled={testing || !testTo}>
          {testing ? 'Sending…' : 'Send test email'}
        </button>
      </div>

      <EmailGroupsCard />
    </div>
  );
}

function EmailGroupsCard() {
  const [groups, setGroups] = useState<EmailGroup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState<{ mode: 'create' } | { mode: 'edit'; group: EmailGroup } | null>(null);
  const [deleting, setDeleting] = useState<EmailGroup | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function refresh() {
    api
      .listEmailGroups()
      .then(setGroups)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load email groups'));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteEmailGroup(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this group');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Email Groups</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Named lists of customers Communications &gt; Email can send to as a single recipient group.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowForm({ mode: 'create' })}>
          Create Group
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!groups || groups.length === 0 ? (
        <div className="empty-state">{groups === null ? 'Loading…' : 'No email groups yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Customers</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g._id}>
                <td>{g.name}</td>
                <td>{g.customers.length}</td>
                <td>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setShowForm({ mode: 'edit', group: g })}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(g)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showForm && (
        <EditEmailGroupModal
          initial={showForm.mode === 'edit' ? showForm.group : undefined}
          onClose={() => setShowForm(null)}
          onSaved={() => {
            setShowForm(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete this group?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes <strong>{deleting.name}</strong>. It doesn't affect the customers in it or any
            emails already sent to it.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)} disabled={deleteBusy}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete group'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function EditEmailGroupModal({
  initial,
  onClose,
  onSaved,
}: {
  initial?: EmailGroup;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set(initial?.customers.map((c) => c._id) ?? []));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .listCustomers()
      .then(setCustomers)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load customers'));
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = (customers ?? [])
    .filter((c) => c.name.toLowerCase().includes(q) || (c.email ?? '').toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const input = { name, customers: Array.from(selected) };
      if (initial) {
        await api.updateEmailGroup(initial._id, input);
      } else {
        await api.createEmailGroup(input);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save this group');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? 'Edit Email Group' : 'Create Email Group'} onClose={onClose} wide>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Group name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Newsletter subscribers" required autoFocus />
        </div>
        <div className="field">
          <label>
            Customers {selected.size > 0 && <span style={{ fontWeight: 400, color: 'var(--muted)' }}>({selected.size} selected)</span>}
          </label>
          <input
            type="text"
            placeholder="Search customers by name or email…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 16 }}>
          {customers === null ? (
            <div style={{ padding: 16, color: 'var(--muted)' }}>Loading…</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: 16, color: 'var(--muted)' }}>No matching customers.</div>
          ) : (
            filtered.map((c) => (
              <label
                key={c._id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 12px',
                  borderBottom: '1px solid var(--border)',
                  fontWeight: 400,
                  cursor: 'pointer',
                }}
              >
                <input type="checkbox" checked={selected.has(c._id)} onChange={() => toggle(c._id)} />
                <span style={{ minWidth: 0 }}>
                  <div>{c.name}</div>
                  <div style={{ color: 'var(--muted)', fontSize: 12 }}>{c.email}</div>
                </span>
              </label>
            ))
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : initial ? 'Save Changes' : 'Create Group'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// The fixed set of places in the app that offer "Send email" alongside
// "Copy link" -- kept in sync by hand with those call sites (CustomersPage,
// CustomerDetailPage, AddPetChoiceModal) and with the backend's EmailTrigger
// enum. One template per trigger, so there's never ambiguity about which
// template a given "Send email" button will use.
export const EMAIL_TRIGGERS: { value: EmailTrigger; label: string; description: string }[] = [
  {
    value: 'registration',
    label: 'New customer registration',
    description: 'Sent when staff create a new customer and choose "Send email" instead of copying the link.',
  },
  {
    value: 'update_info',
    label: 'Update info request',
    description: 'Sent when staff set a customer to "Update info" and choose "Send email".',
  },
  {
    value: 'add_pet',
    label: 'Add a pet',
    description: 'Sent when staff choose "Send email" from the "New pet" dialog instead of "Copy link".',
  },
  {
    value: 'invoice',
    label: 'Invoice Template',
    description: 'Sent from Invoices & Quotes when staff choose "Send" on an invoice.',
  },
  {
    value: 'quote',
    label: 'Quote Template',
    description: 'Sent from Invoices & Quotes when staff choose "Send" on a quote.',
  },
  {
    value: 'payment_received',
    label: 'Thank You for Payment',
    description: 'Offered after a payment is recorded against an invoice (Record Payment, Add payment, or the staff app) -- staff are asked whether to send it. Also resendable from Financial > Payments.',
  },
  {
    value: 'form',
    label: 'Forms',
    description: 'Sent from Settings > Forms (or a customer\'s "Forms" tab) when staff choose "Send email" for a form link.',
  },
  {
    value: 'deposit_request',
    label: 'Request Deposit',
    description: 'Sent from Invoices & Quotes when staff choose "Request Deposit" on an invoice.',
  },
  {
    value: 'portal_login_code',
    label: 'Portal Login Code',
    description: 'Sent to a customer app user on first-time login — a 6-digit code to verify their email and set a password.',
  },
  {
    value: 'portal_password_reset',
    label: 'Portal Password Reset',
    description: 'Sent when a customer app user (or staff via the Customer Portal card) requests a password reset — a 6-digit code.',
  },
  {
    value: 'portal_enabled',
    label: 'Customer Portal Enabled',
    description: 'Sent to a customer when staff switch on their Customer Portal access (Customer Defaults > Customer Portal).',
  },
  {
    value: 'portal_web_login_code',
    label: 'Customer Portal Sign-in Code',
    description: 'Sent when a customer signs in to the web customer portal — a 6-digit code (valid for 10 minutes), after which they confirm the last 3 digits of their mobile number.',
  },
  {
    value: 'post_registration',
    label: 'Post Registration Email',
    description:
      'Sent when a customer clicks "Send a copy by Email" on the intake form\'s own thank-you screen, right after completing their registration -- carries a PDF of what they just submitted as an attachment.',
  },
  {
    value: 'form_copy',
    label: 'Form Copy',
    description:
      'Sent when staff choose "Email a copy to customer" after completing a form on the customer\'s behalf (e.g. a Boarding & Day Care check-in/check-out) -- carries a PDF of what was just submitted as an attachment.',
  },
  {
    value: 'booking_confirmation',
    label: 'Booking Confirmation',
    description:
      'Sent when staff choose "Send by Email" in the Booking Confirmation preview on a Boarding & Day Care booking -- carries the confirmation PDF as an attachment.',
  },
  {
    value: 'generic',
    label: 'Generic Email',
    description:
      'The wrapper used by Communications > Email for one-off emails to customers or groups -- {{emailBodyText}} is where the text and formatting composed there is inserted.',
  },
  {
    value: 'pre_boarding',
    label: 'Pre-Boarding Questionnaire',
    description: 'Sent from the Pre-Boarding page when staff choose "Send email" on a pre-boarding form.',
  },
  {
    value: 'payment_overdue',
    label: 'Payment Overdue',
    description: 'Sent from Invoices & Quotes when staff choose "Overdue Payment" on an unpaid invoice -- a reminder of the outstanding balance.',
  },
];

// Every trigger is edited as raw HTML (RichTextEditor) and sent through as-is
// aside from placeholder substitution, so the same formatting toolbar (bold/
// italic/underline/font/colour/box/line/button/etc.) is available everywhere,
// not just on invoice/quote/deposit_request. Kept as a named predicate (all
// its call sites read more clearly with it) rather than deleted outright, and
// kept in sync by hand with the equivalent flag in settings.service.ts.
function isHtmlBodyTrigger(_trigger: EmailTrigger): boolean {
  return true;
}

function EmailTemplatesTab() {
  const [templates, setTemplates] = useState<EmailTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<EmailTrigger | null>(null);
  const [deleting, setDeleting] = useState<EmailTrigger | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // Optional A–Z sort by the "Used for" label or the template Name column.
  const [sort, setSort] = useState<{ col: 'usedFor' | 'name'; asc: boolean } | null>(null);

  function toggleSort(col: 'usedFor' | 'name') {
    setSort((s) => (s && s.col === col ? { col, asc: !s.asc } : { col, asc: true }));
  }

  function refresh() {
    api.listEmailTemplates().then(setTemplates).catch((err) => setError(err.message));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteEmailTemplate(deleting);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete template');
    } finally {
      setDeleteBusy(false);
    }
  }

  if (error) return <div className="error-banner">{error}</div>;
  if (!templates) return <div className="empty-state">Loading…</div>;

  const byTrigger = new Map(templates.map((t) => [t.trigger, t]));

  const rows = [...EMAIL_TRIGGERS];
  if (sort) {
    rows.sort((a, b) => {
      const av = sort.col === 'usedFor' ? byTrigger.get(a.value)?.label ?? a.label : byTrigger.get(a.value)?.name ?? '';
      const bv = sort.col === 'usedFor' ? byTrigger.get(b.value)?.label ?? b.label : byTrigger.get(b.value)?.name ?? '';
      const cmp = av.toLowerCase().localeCompare(bv.toLowerCase());
      return sort.asc ? cmp : -cmp;
    });
  }
  const arrow = (col: 'usedFor' | 'name') => (sort?.col === col ? (sort.asc ? ' ▲' : ' ▼') : '');

  return (
    <div>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th
                onClick={() => toggleSort('usedFor')}
                style={{ cursor: 'pointer', userSelect: 'none' }}
                title="Sort by Used for"
              >
                Used for{arrow('usedFor')}
              </th>
              <th
                onClick={() => toggleSort('name')}
                style={{ cursor: 'pointer', userSelect: 'none' }}
                title="Sort by Name"
              >
                Name{arrow('name')}
              </th>
              <th>Subject</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((trigger) => {
              const template = byTrigger.get(trigger.value);
              return (
                <tr key={trigger.value}>
                  <td>
                    <div>{template?.label ?? trigger.label}</div>
                    <div style={{ color: 'var(--muted)', fontSize: '0.78rem', marginTop: 2 }}>
                      {trigger.description}
                    </div>
                  </td>
                  <td>{template?.name ?? <span style={{ color: 'var(--muted)' }}>Not configured</span>}</td>
                  <td>{template?.subject ?? '—'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 2 }}>
                      <button className="btn-link" onClick={() => setEditing(trigger.value)}>
                        {template ? 'Edit' : 'Set up'}
                      </button>
                      {template && (
                        <button
                          className="icon-btn icon-btn-danger"
                          title="Delete"
                          onClick={() => setDeleting(trigger.value)}
                        >
                          <TrashIcon />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <EditTemplateModal
          trigger={editing}
          template={byTrigger.get(editing) ?? null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete email template?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            "Send email" for <strong>{EMAIL_TRIGGERS.find((t) => t.value === deleting)?.label}</strong> won't be
            available again until a new template is set up for it.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete template'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// Sample line items for the invoice/quote template Preview -- matches the
// column set and inline-style markup buildItemsTableHtml() generates in
// backend/src/common/invoice-email.util.ts, so what staff see in Preview
// matches what actually sends.
const SAMPLE_LINE_ITEMS = [
  { description: '30 Minute Weekday Group Walk', quantity: 3, unitPrice: 10.5, discountPercent: 0 },
  { description: '1 Daily Pet Visit (Up to 20 Mins)', quantity: 1, unitPrice: 10, discountPercent: 10 },
];

function sampleSubtotal(): number {
  return SAMPLE_LINE_ITEMS.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice * (1 - item.discountPercent / 100),
    0,
  );
}

const BUSINESS_PLACEHOLDERS = [
  { key: 'logo', hint: "the business's logo (Settings > Business Info)" },
  { key: 'businessName', hint: 'business name' },
  { key: 'businessAddress', hint: 'business address' },
  { key: 'businessTown', hint: 'business town' },
  { key: 'businessPostcode', hint: 'business postcode' },
  { key: 'businessTelephone', hint: 'business telephone' },
  { key: 'businessEmail', hint: 'business email' },
  { key: 'businessWebsite', hint: 'business website' },
];

// Settings > Invoices > Bank Details -- only meaningful for the triggers
// that ask a customer to pay something (invoice, quote, deposit_request,
// payment_overdue).
const BANK_PLACEHOLDERS = [
  { key: 'bank_name', hint: 'bank name (Settings > Invoices > Bank Details)' },
  { key: 'sort_code', hint: 'sort code' },
  { key: 'account_number', hint: 'account number' },
];

// Address/phone are on the Customer record itself -- available (with no
// extra fetch) for every trigger that's sending to a real customer about a
// specific invoice/quote/payment, but not for the plain "here's your link"
// triggers (registration/update_info/add_pet/form), where the recipient is
// either not a full customer record yet or already knows their own details.
const CUSTOMER_CONTACT_PLACEHOLDERS = [
  { key: 'customer_address', hint: "the customer's address" },
  { key: 'customer_phone', hint: "the customer's phone number" },
];

const PAYMENT_TERMS_PLACEHOLDER = { key: 'payment_terms', hint: 'the payment terms selected on the document' };

const TRIGGER_PLACEHOLDERS: Record<EmailTrigger, { key: string; hint: string }[]> = {
  registration: [
    { key: 'name', hint: "the customer's name" },
    { key: 'link', hint: 'the link being sent' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  update_info: [
    { key: 'name', hint: "the customer's name" },
    { key: 'link', hint: 'the link being sent' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  add_pet: [
    { key: 'name', hint: "the customer's name" },
    { key: 'link', hint: 'the link being sent' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  invoice: [
    { key: 'customer_name', hint: "the customer's name" },
    ...CUSTOMER_CONTACT_PLACEHOLDERS,
    { key: 'subject', hint: "the invoice's Subject field -- wrap in {{#if subject}}...{{/if}} since it's optional" },
    { key: 'items_table', hint: 'an auto-generated table of the line items' },
    { key: 'subtotal', hint: 'the subtotal amount (no £ sign)' },
    { key: 'total', hint: 'the total amount (no £ sign)' },
    { key: 'invoice_number', hint: 'the invoice number' },
    { key: 'invoice_date', hint: 'the issue date' },
    { key: 'due_date', hint: 'the due date' },
    PAYMENT_TERMS_PLACEHOLDER,
    { key: 'invoice_link', hint: 'link to view this invoice online and download it as a PDF' },
    ...BANK_PLACEHOLDERS,
    ...BUSINESS_PLACEHOLDERS,
  ],
  quote: [
    { key: 'customer_name', hint: "the customer's name" },
    ...CUSTOMER_CONTACT_PLACEHOLDERS,
    { key: 'subject', hint: "the quote's Subject field -- wrap in {{#if subject}}...{{/if}} since it's optional" },
    { key: 'items_table', hint: 'an auto-generated table of the line items' },
    { key: 'subtotal', hint: 'the subtotal amount (no £ sign)' },
    { key: 'total', hint: 'the total amount (no £ sign)' },
    { key: 'quote_number', hint: 'the quote number' },
    { key: 'quote_date', hint: 'the issue date' },
    { key: 'valid_until', hint: 'the valid-until date' },
    PAYMENT_TERMS_PLACEHOLDER,
    { key: 'quote_link', hint: 'link to view this quote online, download it as a PDF, and accept or reject it' },
    ...BANK_PLACEHOLDERS,
    ...BUSINESS_PLACEHOLDERS,
  ],
  payment_received: [
    { key: 'customer_name', hint: "the customer's name" },
    ...CUSTOMER_CONTACT_PLACEHOLDERS,
    { key: 'invoice_number', hint: 'the invoice this payment was applied to' },
    { key: 'amount', hint: 'this payment\'s amount (no £ sign)' },
    { key: 'payment_date', hint: 'the date recorded against the payment' },
    { key: 'payment_method', hint: 'how the payment was made (e.g. card, bank transfer) -- if recorded' },
    { key: 'due_date', hint: "the invoice's due date" },
    { key: 'total', hint: "the invoice's total amount (no £ sign)" },
    { key: 'amount_paid', hint: 'everything paid on the invoice so far, including this payment (no £ sign)' },
    {
      key: 'balance_due',
      hint: "remaining balance on the invoice (no £ sign) -- only present if not fully paid; wrap in {{#if balance_due}}...{{/if}}",
    },
    { key: 'paid_in_full', hint: 'only present once the invoice is fully paid; wrap in {{#if paid_in_full}}...{{/if}}' },
    { key: 'invoice_link', hint: 'link to view this invoice online and download it as a PDF' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  form: [
    { key: 'name', hint: "the recipient's name" },
    { key: 'link', hint: 'the link being sent' },
    { key: 'form_name', hint: 'the specific form\'s name -- only present when sent for one particular form' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  deposit_request: [
    { key: 'customer_name', hint: "the customer's name" },
    ...CUSTOMER_CONTACT_PLACEHOLDERS,
    { key: 'invoice_number', hint: 'the invoice number' },
    { key: 'invoice_total', hint: "the invoice's total amount (no £ sign)" },
    { key: 'due_date', hint: 'the invoice due date' },
    PAYMENT_TERMS_PLACEHOLDER,
    { key: 'deposit_percentage', hint: 'the configured deposit percentage (no % sign)' },
    { key: 'deposit_amount', hint: 'the calculated deposit amount (no £ sign)' },
    { key: 'remaining_balance', hint: 'the invoice total minus the deposit amount (no £ sign)' },
    { key: 'invoice_link', hint: 'link to view this invoice online and download it as a PDF' },
    ...BANK_PLACEHOLDERS,
    ...BUSINESS_PLACEHOLDERS,
  ],
  portal_login_code: [
    { key: 'customer_name', hint: "the customer's name" },
    { key: 'code', hint: 'the 6-digit login code (valid for 48 hours)' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  portal_password_reset: [
    { key: 'customer_name', hint: "the customer's name" },
    { key: 'code', hint: 'the 6-digit reset code (valid for 48 hours)' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  portal_enabled: [
    { key: 'customer_name', hint: "the customer's name" },
    ...BUSINESS_PLACEHOLDERS,
  ],
  portal_web_login_code: [
    { key: 'customer_name', hint: "the customer's name" },
    { key: 'code', hint: 'the 6-digit sign-in code (valid for 10 minutes)' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  post_registration: [
    { key: 'name', hint: "the customer's name" },
    ...BUSINESS_PLACEHOLDERS,
  ],
  form_copy: [
    { key: 'name', hint: "the customer's name" },
    { key: 'form_name', hint: 'the name of the completed form (e.g. "Arrival Check-In")' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  booking_confirmation: [
    { key: 'name', hint: "the customer's name" },
    { key: 'booking_reference', hint: 'the booking reference, e.g. BK00005' },
    { key: 'booking_type', hint: 'Boarding or Day Care' },
    { key: 'pet_names', hint: "the booked pets' names, comma-separated" },
    { key: 'drop_off', hint: 'the drop-off date and time' },
    { key: 'pick_up', hint: 'the pick-up date and time' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  payment_overdue: [
    { key: 'customer_name', hint: "the customer's name" },
    ...CUSTOMER_CONTACT_PLACEHOLDERS,
    { key: 'invoice_number', hint: 'the invoice number' },
    { key: 'invoice_date', hint: 'the issue date' },
    { key: 'due_date', hint: 'the invoice due date' },
    { key: 'days_overdue', hint: 'how many days past the due date it is (0 on the due date itself)' },
    PAYMENT_TERMS_PLACEHOLDER,
    { key: 'invoice_total', hint: "the invoice's total amount (no £ sign)" },
    { key: 'amount_paid', hint: 'how much has been paid so far (no £ sign)' },
    { key: 'balance_due', hint: 'the outstanding balance (no £ sign)' },
    { key: 'invoice_link', hint: 'link to view this invoice online and download it as a PDF' },
    ...BANK_PLACEHOLDERS,
    ...BUSINESS_PLACEHOLDERS,
  ],
  pre_boarding: [
    { key: 'name', hint: "the owner's first name" },
    { key: 'dog_names', hint: '"your dog" or "your dogs" (the owner fills in the names on the form)' },
    { key: 'link', hint: 'the link to the questionnaire' },
    ...BUSINESS_PLACEHOLDERS,
  ],
  generic: [
    { key: 'name', hint: "the recipient's name" },
    { key: 'campaignSubject', hint: 'the subject typed when composing the email in Communications > Email' },
    { key: 'emailBodyText', hint: 'the text and formatting composed in Communications > Email -- put this where the message itself should appear' },
    ...BUSINESS_PLACEHOLDERS,
  ],
};

// Prefilled the first time staff "Set up" the Invoice/Quote template, so
// they start from a working layout rather than a blank editor. Each logical
// section (document details, items, totals) is its own bordered/shaded
// "card" -- plain unstyled tables/paragraphs directly on the white email
// background read as unfinished, so nothing here is left bare.
function buildDocumentTemplateStarter(kind: 'invoice' | 'quote'): string {
  const noun = kind === 'invoice' ? 'invoice' : 'quote';
  const numberField = kind === 'invoice' ? 'invoice_number' : 'quote_number';
  const numberLabel = kind === 'invoice' ? 'Invoice #' : 'Quote #';
  const dateField = kind === 'invoice' ? 'invoice_date' : 'quote_date';
  const dateLabel = kind === 'invoice' ? 'Invoice Date' : 'Quote Date';
  const dueField = kind === 'invoice' ? 'due_date' : 'valid_until';
  const dueLabel = kind === 'invoice' ? 'Due Date' : 'Valid Until';
  const card = 'background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px;';
  const row = 'padding:5px 0;';
  return `<div style="max-width:600px;margin:0 auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;">
<div style="background:#0f3a5f;color:#fff;padding:20px 24px;">
{{logo}}
<strong style="font-size:1.15rem;">{{businessName}}</strong>
</div>
<div style="padding:24px;background:#ffffff;">
<p style="margin:0 0 16px;">Hi {{customer_name}},</p>
<p style="margin:0 0 20px;">Please find your ${noun} below.{{#if subject}} {{subject}}{{/if}}</p>
<div style="${card}padding:16px 20px;margin-bottom:20px;">
<table style="width:100%;border-collapse:collapse;font-size:14px;">
<tr><td style="${row}color:#6b7280;">${numberLabel}</td><td style="${row}text-align:right;font-weight:700;">{{${numberField}}}</td></tr>
<tr><td style="${row}color:#6b7280;">${dateLabel}</td><td style="${row}text-align:right;">{{${dateField}}}</td></tr>
{{#if ${dueField}}}<tr><td style="${row}color:#6b7280;">${dueLabel}</td><td style="${row}text-align:right;">{{${dueField}}}</td></tr>{{/if}}
</table>
</div>
<div style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:20px;">
{{items_table}}
</div>
<div style="${card}padding:16px 20px;max-width:280px;margin-left:auto;">
<table style="width:100%;border-collapse:collapse;font-size:14px;">
<tr><td style="${row}color:#6b7280;">Sub Total</td><td style="${row}text-align:right;">£{{subtotal}}</td></tr>
<tr><td style="padding:8px 0 0;font-weight:700;border-top:1px solid #e5e7eb;">Total (£)</td><td style="padding:8px 0 0;text-align:right;font-weight:700;border-top:1px solid #e5e7eb;">£{{total}}</td></tr>
</table>
</div>
{{#if bank_name}}<div style="${card}padding:16px 20px;margin-top:20px;">
<div style="font-weight:700;margin-bottom:8px;">Payment Details</div>
<table style="width:100%;border-collapse:collapse;font-size:14px;">
<tr><td style="${row}color:#6b7280;">Bank Name</td><td style="${row}text-align:right;">{{bank_name}}</td></tr>
<tr><td style="${row}color:#6b7280;">Sort Code</td><td style="${row}text-align:right;">{{sort_code}}</td></tr>
<tr><td style="${row}color:#6b7280;">Account Number</td><td style="${row}text-align:right;">{{account_number}}</td></tr>
</table>
</div>{{/if}}
</div>
</div>`;
}

const INVOICE_TEMPLATE_STARTER = buildDocumentTemplateStarter('invoice');
const QUOTE_TEMPLATE_STARTER = buildDocumentTemplateStarter('quote');

// A light header/footer wrapper around {{emailBodyText}} -- the actual
// message text/formatting composed in Communications > Email is inserted
// there untouched, so this starter mostly just needs to not leave the
// placeholder looking bare on a blank white background.
const GENERIC_TEMPLATE_STARTER = `<div style="max-width:600px;margin:0 auto;font-family:Arial,Helvetica,sans-serif;">
<div style="padding:8px 0 20px;">{{logo}}<strong style="font-size:1.15rem;">{{businessName}}</strong></div>
<p style="margin:0 0 16px;">Hi {{name}},</p>
{{emailBodyText}}
<p style="margin:24px 0 0;color:#6b7280;font-size:0.85rem;">{{businessName}} · {{businessAddress}}, {{businessTown}} {{businessPostcode}} · {{businessTelephone}}</p>
</div>`;

function starterBody(trigger: EmailTrigger): string {
  if (trigger === 'invoice') return INVOICE_TEMPLATE_STARTER;
  if (trigger === 'quote') return QUOTE_TEMPLATE_STARTER;
  if (trigger === 'generic') return GENERIC_TEMPLATE_STARTER;
  return '';
}

function EditTemplateModal({
  trigger,
  template,
  onClose,
  onSaved,
}: {
  trigger: EmailTrigger;
  template: EmailTemplate | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const meta = EMAIL_TRIGGERS.find((t) => t.value === trigger)!;
  const [label, setLabel] = useState(template?.label ?? meta.label);
  const [name, setName] = useState(template?.name ?? (isHtmlBodyTrigger(trigger) ? meta.label : ''));
  const [subject, setSubject] = useState(
    template?.subject ??
      (trigger === 'generic' ? '{{campaignSubject}}' : isHtmlBodyTrigger(trigger) ? `Your ${trigger} from {{businessName}}` : ''),
  );
  const [body, setBody] = useState(() => {
    if (!template?.body) return starterBody(trigger);
    // A template saved back when this trigger was still plain-text (e.g.
    // deposit_request before it gained a rich-text editor) has literal "\n"
    // line breaks, not markup -- dropped straight into contentEditable's
    // innerHTML those collapse into one run-on line. Only plain-text-looking
    // bodies (no tags) get converted; anything already HTML is left as-is.
    if (isHtmlBodyTrigger(trigger) && !/<[a-z][\s\S]*>/i.test(template.body)) {
      return template.body.replace(/\n/g, '<br>');
    }
    return template.body;
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [businessInfo, setBusinessInfo] = useState<BusinessInfo | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const richTextRef = useRef<RichTextEditorHandle>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api.getBusinessInfo().then(setBusinessInfo).catch(() => {});
  }, []);

  // Inserts at the current cursor position in whichever body editor is
  // active -- RichTextEditor owns its own cursor internally (via the ref
  // handle), but the plain <textarea> is rendered right here, so its
  // insertion has to be handled directly against its own selection range.
  function handleInsertPlaceholder(token: string) {
    if (isHtmlBodyTrigger(trigger)) {
      richTextRef.current?.insertText(token);
      return;
    }
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart ?? body.length;
    const end = ta.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // RichTextEditor isn't a native input, so the form's `required` attribute
    // can't enforce a non-empty body for it the way it does for the textarea.
    if (isHtmlBodyTrigger(trigger) && !body.replace(/<[^>]*>/g, '').trim()) {
      setError('Email body is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.saveEmailTemplate(trigger, { name, subject, body, label: label.trim() || undefined });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`${template ? 'Edit' : 'Set up'} template — ${meta.label}`} onClose={onClose} wide>
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginTop: -6 }}>{meta.description}</p>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Used for (title)</label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={meta.label}
          />
        </div>
        <div className="field">
          <label>Template name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Welcome email"
            required
            autoFocus
          />
        </div>
        <div className="field">
          <label>Subject</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Welcome to PawfectPets Sherborne!"
            required
          />
        </div>
        <div className="field">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <label>Email Body</label>
            <select
              className="insert-var-select"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleInsertPlaceholder(e.target.value);
                e.target.value = '';
              }}
            >
              <option value="" disabled>
                Insert variable…
              </option>
              {TRIGGER_PLACEHOLDERS[trigger].map((p) => (
                <option key={p.key} value={`{{${p.key}}}`}>
                  {`{{${p.key}}}`} — {p.hint}
                </option>
              ))}
            </select>
          </div>
          {isHtmlBodyTrigger(trigger) ? (
            <RichTextEditor ref={richTextRef} value={body} onChange={setBody} />
          ) : (
            <textarea
              ref={textareaRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={8}
              placeholder={`Hi {{name}},\n\nPlease complete your registration using the link below:\n{{link}}\n\nThanks,\nPawfectPets Sherborne`}
              required
            />
          )}
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            Sent as HTML.
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowPreview(true)}
            disabled={!businessInfo}
          >
            Preview
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save template'}
          </button>
        </div>
      </form>

      {showPreview && businessInfo && (
        <TemplatePreviewModal
          trigger={trigger}
          subject={subject}
          body={body}
          businessInfo={businessInfo}
          onClose={() => setShowPreview(false)}
        />
      )}
    </Modal>
  );
}

function TemplatePreviewModal({
  trigger,
  subject,
  body,
  businessInfo,
  onClose,
}: {
  trigger: EmailTrigger;
  subject: string;
  body: string;
  businessInfo: BusinessInfo;
  onClose: () => void;
}) {
  const businessVars: Record<string, string> = {
    businessName: businessInfo.name,
    businessAddress: businessInfo.address,
    businessTown: businessInfo.town,
    businessPostcode: businessInfo.postcode,
    businessTelephone: businessInfo.telephone,
    businessEmail: businessInfo.email,
    businessWebsite: businessInfo.website,
  };
  // Every trigger is now rendered as real HTML (see isHtmlBodyTrigger) --
  // this only chooses which *sample vars* fit the trigger's own actual
  // placeholders, since that's still trigger-specific regardless of the
  // htmlBody/plain-text distinction that used to gate this.
  const htmlBody = isHtmlBodyTrigger(trigger);
  const isQuote = trigger === 'quote';
  const isDepositRequest = trigger === 'deposit_request';
  const isPaymentOverdue = trigger === 'payment_overdue';
  const isPaymentReceived = trigger === 'payment_received';
  const isDocumentTrigger = isQuote || isDepositRequest || isPaymentOverdue || trigger === 'invoice';
  const sampleContactVars = { customer_address: '1 Example Street, Sherborne, DT9 3AB', customer_phone: '07700 900123' };
  const vars: Record<string, string | undefined> = isDocumentTrigger
    ? {
        ...businessVars,
        ...sampleContactVars,
        customer_name: 'Jane Smith',
        subject: 'August boarding',
        subtotal: sampleSubtotal().toFixed(2),
        total: sampleSubtotal().toFixed(2),
        payment_terms: 'End of the Month',
        bank_name: businessInfo.bankName,
        sort_code: businessInfo.sortCode,
        account_number: businessInfo.accountNumber,
        ...(isDepositRequest
          ? {
              invoice_number: 'INV-2026-00001',
              invoice_total: sampleSubtotal().toFixed(2),
              due_date: '28/08/2026',
              deposit_percentage: '20',
              deposit_amount: (sampleSubtotal() * 0.2).toFixed(2),
              remaining_balance: (sampleSubtotal() * 0.8).toFixed(2),
              invoice_link: `${INTAKE_URL}/invoices/sample-id`,
            }
          : isPaymentOverdue
            ? {
                invoice_number: 'INV-2026-00001',
                invoice_date: '21/08/2026',
                due_date: '28/08/2026',
                days_overdue: '14',
                invoice_total: sampleSubtotal().toFixed(2),
                amount_paid: (sampleSubtotal() * 0.2).toFixed(2),
                balance_due: (sampleSubtotal() * 0.8).toFixed(2),
                invoice_link: `${INTAKE_URL}/invoices/sample-id`,
              }
          : isQuote
            ? {
                quote_number: 'QUO-2026-00001',
                quote_date: '21/08/2026',
                valid_until: '28/08/2026',
                quote_link: `${INTAKE_URL}/quotes/sample-id`,
              }
            : {
                invoice_number: 'INV-2026-00001',
                invoice_date: '21/08/2026',
                due_date: '28/08/2026',
                invoice_link: `${INTAKE_URL}/invoices/sample-id`,
              }),
      }
    : isPaymentReceived
      ? {
          ...businessVars,
          ...sampleContactVars,
          customer_name: 'Jane Smith',
          invoice_number: 'INV-2026-00001',
          amount: '25.00',
          payment_date: '21/08/2026',
          payment_method: 'card',
          due_date: '28/08/2026',
          total: '75.00',
          amount_paid: '25.00',
          balance_due: '50.00',
          invoice_link: `${INTAKE_URL}/invoices/sample-id`,
        }
      : {
          ...businessVars,
          name: 'Jane Smith',
          link: `${INTAKE_URL}/intake/sample-id`,
          form_name: trigger === 'form' ? 'Medication Authentication' : undefined,
          campaignSubject: trigger === 'generic' ? 'A note from the team' : undefined,
        };
  const logoTag = businessInfo.logoImage
    ? `<img src="${businessInfo.logoImage}" alt="${escapeHtml(businessInfo.name)}" style="max-height:60px;max-width:220px;display:block;" />`
    : '';
  const rawVars: Record<string, string> = isDocumentTrigger
    ? { logo: logoTag, items_table: buildItemsTableHtml(SAMPLE_LINE_ITEMS) }
    : trigger === 'generic'
      ? { logo: logoTag, emailBodyText: '<p>This is a sample of the message text staff would compose in Communications &gt; Email.</p>' }
      : { logo: logoTag };
  const renderedSubject = interpolateSubject(subject, vars);
  // Wrapped the same way SettingsService.sendTemplatedEmail wraps every
  // htmlBody trigger's body before actually sending it.
  const interpolated = interpolateBody(body, vars, rawVars, htmlBody);
  const renderedBody = htmlBody ? `<div style="max-width:600px;margin:0 auto;">${interpolated}</div>` : interpolated;

  return (
    <Modal title="Preview email" onClose={onClose} wide>
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginTop: -6 }}>
        Filled in with a sample customer and your saved Business Info — this is how the sent email will look.
      </p>
      <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
        <div style={{ background: 'var(--sage)', padding: '10px 16px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--muted)', textTransform: 'uppercase' }}>Subject</div>
          <div style={{ fontWeight: 600 }}>
            {renderedSubject || <em style={{ color: 'var(--muted)', fontWeight: 400 }}>(no subject)</em>}
          </div>
        </div>
        <div
          style={{ padding: '16px 20px', background: '#fff', lineHeight: 1.5 }}
          dangerouslySetInnerHTML={{
            __html: renderedBody || '<em style="color:var(--muted)">(no body)</em>',
          }}
        />
      </div>
      <div className="modal-actions">
        <button className="btn btn-primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}

function InvoicesSettingsTab() {
  return (
    <div>
      <ProductsCard />
      <BankHolidaysCard />
      <AnnualLeaveCard />
      <PdfTemplateDesigner />
      <InvoiceTermsCard />
      <BankDetailsCard />
      <NotesMessageCard kind="invoice" />
      <NotesMessageCard kind="quote" />
      <PriceListInformationCard />
    </div>
  );
}

function BookingsSettingsTab() {
  return (
    <div>
      <VisitsCard />
      <ProductMappingCard
        title="Day Care"
        description="Maps each Day Care option to the product used for it."
        fields={[
          { key: 'dayCareHalfDayProduct', label: 'Half Day' },
          { key: 'dayCareSecondDogHalfDayProduct', label: '2nd Dog Half Day' },
          { key: 'dayCareFullDayProduct', label: 'Full Day' },
          { key: 'dayCareSecondDogFullDayProduct', label: '2nd Dog Full Day' },
        ]}
      />
      <ProductMappingCard
        title="Boarding"
        description="Maps each Boarding option to the product used for it. The first day (and every full 24h after) charges Per Day; whatever's left over rounds up to a Half Day (12h or less) or another full Per Day charge (more than 12h)."
        fields={[
          { key: 'boardingPerDayProduct', label: 'Per Day' },
          { key: 'boardingSecondDogPerDayProduct', label: '2nd Dog Per Day' },
          { key: 'boardingHalfDayProduct', label: 'Half Day' },
          { key: 'boardingSecondDogHalfDayProduct', label: '2nd Dog Half Day' },
        ]}
      />
    </div>
  );
}

// Distinct from the "Bookings" tab above (which maps Visit/Day Care/
// Boarding options to invoicing products) -- this one is for day-to-day
// boarding operations: the new Booking quote -> ... -> Invoice paid
// workflow's reference numbering and which Form each of its three stages
// uses, plus Checklists (unchanged).
function BoardingSettingsTab() {
  return (
    <div>
      <BookingReferenceCard />
      <BookingRichTextCard
        title="Booking Information"
        field="bookingInformation"
        description="Shown at the top of the Booking Confirmation PDF, before the booking details -- e.g. a welcome message or what happens next. Use &quot;Insert variable&quot; to fill in details per booking, like the pet's name or drop-off time."
      />
      <BookingRichTextCard
        title="Booking Terms"
        field="bookingTerms"
        description="Shown at the end of the Booking Confirmation PDF -- e.g. drop-off/collection policy, cancellation terms, what to bring. Use &quot;Insert variable&quot; to fill in details per booking."
      />
      <PreCheckInCard />
      <CheckInFormCard />
      <CheckOutFormCard />
      <IncidentReportFormCard />
      <CustomerRiskAssessmentFormCard />
      <ChecklistsCard />
    </div>
  );
}

function BookingReferenceCard() {
  const [template, setTemplate] = useState('');
  const [nextNumber, setNextNumber] = useState('1');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .getBusinessInfo()
      .then((info) => {
        setTemplate(info.bookingRefTemplate);
        setNextNumber(String(info.bookingRefNextNumber));
        setLoaded(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load booking reference'));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await api.updateBusinessInfo({ bookingRefTemplate: template, bookingRefNextNumber: Number(nextNumber) || 1 });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save booking reference');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Booking reference</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        The reference each new Boarding &amp; Day Care booking is given, same pattern as invoice and quote numbers.
      </p>
      {error && <div className="error-banner">{error}</div>}
      {!loaded ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field-row">
            <div className="field">
              <label>Format</label>
              <input type="text" value={template} onChange={(e) => setTemplate(e.target.value)} placeholder="BK-{year}-{seq}" />
            </div>
            <div className="field">
              <label>Next reference</label>
              <input type="number" min="1" step="1" value={nextNumber} onChange={(e) => setNextNumber(e.target.value)} />
            </div>
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', gap: 12 }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>}
          </div>
        </form>
      )}
    </div>
  );
}

// A rich-text block (with the Insert variable… picker) that's printed on the
// Booking Confirmation PDF (admin/src/pdf/bookingConfirmationPdf.ts) --
// "Booking Information" opens the PDF ahead of the booking details,
// "Booking Terms" closes it.
function BookingRichTextCard({
  title,
  description,
  field,
}: {
  title: string;
  description: string;
  field: 'bookingInformation' | 'bookingTerms';
}) {
  const richTextRef = useRef<RichTextEditorHandle>(null);
  const [text, setText] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .getBusinessInfo()
      .then((info) => {
        setText(info[field] ?? '');
        setLoaded(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : `Failed to load ${title.toLowerCase()}`));
  }, [field, title]);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await api.updateBusinessInfo({ [field]: text });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to save ${title.toLowerCase()}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>{title}</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>{description}</p>
      {error && <div className="error-banner">{error}</div>}
      {!loaded ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <select
              className="insert-var-select"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) richTextRef.current?.insertText(e.target.value);
                e.target.value = '';
              }}
            >
              <option value="" disabled>
                Insert variable…
              </option>
              {BOOKING_PLACEHOLDERS.map((p) => (
                <option key={p.key} value={`{{${p.key}}}`}>
                  {`{{${p.key}}}`} — {p.hint}
                </option>
              ))}
            </select>
          </div>
          <RichTextEditor ref={richTextRef} value={text} onChange={setText} />
          <div className="modal-actions" style={{ justifyContent: 'flex-start', gap: 12, marginTop: 12 }}>
            <button className="btn btn-primary" type="button" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>}
          </div>
        </>
      )}
    </div>
  );
}

// A plain <select> of every Form, used by the cards below for their
// Boarding/Day Care form pickers.
function FormPicker({
  forms,
  value,
  onChange,
  label,
}: {
  forms: FormRecord[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">None configured</option>
        {forms.map((f) => (
          <option key={f._id} value={f._id}>
            {f.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function useBoardingWorkflowSettings() {
  const [settings, setSettings] = useState<BoardingWorkflowSettings | null>(null);
  const [forms, setForms] = useState<FormRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  function refresh() {
    api
      .getBoardingWorkflowSettings()
      .then(setSettings)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load Boarding settings'));
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refresh, []);
  useEffect(() => {
    api.listForms().then(setForms).catch(() => {});
  }, []);

  return { settings, forms, error, refresh };
}

function PreCheckInCard() {
  const { settings, forms, error: loadError, refresh } = useBoardingWorkflowSettings();
  const [daysBefore, setDaysBefore] = useState('2');
  const [formBoarding, setFormBoarding] = useState('');
  const [formDayCare, setFormDayCare] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setDaysBefore(String(settings.preCheckInDaysBefore));
    setFormBoarding(settings.preCheckInFormBoarding ?? '');
    setFormDayCare(settings.preCheckInFormDayCare ?? '');
  }, [settings]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBoardingWorkflowSettings({
        preCheckInDaysBefore: Number(daysBefore) || 0,
        preCheckInFormBoarding: formBoarding || undefined,
        preCheckInFormDayCare: formDayCare || undefined,
      });
      setSaved(true);
      refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save pre-check-in settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Pre-check-in</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        Emailed to the customer automatically ahead of drop-off, using a form from Settings &gt; Forms. Boarding and
        Day Care use their own forms.
      </p>
      {(loadError || saveError) && <div className="error-banner">{loadError ?? saveError}</div>}
      {!settings ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Send before drop-off (days)</label>
            <input type="number" min="0" step="1" value={daysBefore} onChange={(e) => setDaysBefore(e.target.value)} />
          </div>
          <div className="field-row">
            <FormPicker forms={forms} value={formBoarding} onChange={setFormBoarding} label="Boarding form" />
            <FormPicker forms={forms} value={formDayCare} onChange={setFormDayCare} label="Day Care form" />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', gap: 12 }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>}
          </div>
        </form>
      )}
    </div>
  );
}

function CheckInFormCard() {
  const { settings, forms, error: loadError, refresh } = useBoardingWorkflowSettings();
  const [formBoarding, setFormBoarding] = useState('');
  const [formDayCare, setFormDayCare] = useState('');
  const [requirePhoto, setRequirePhoto] = useState(true);
  const [requireSignature, setRequireSignature] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setFormBoarding(settings.checkInFormBoarding ?? '');
    setFormDayCare(settings.checkInFormDayCare ?? '');
    setRequirePhoto(settings.checkInRequirePhoto);
    setRequireSignature(settings.checkInRequireSignature);
  }, [settings]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBoardingWorkflowSettings({
        checkInFormBoarding: formBoarding || undefined,
        checkInFormDayCare: formDayCare || undefined,
        checkInRequirePhoto: requirePhoto,
        checkInRequireSignature: requireSignature,
      });
      setSaved(true);
      refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save check-in settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Check-in form</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        What staff fill in when a dog arrives, from the booking's Forms card. Boarding and Day Care use their own
        forms.
      </p>
      {(loadError || saveError) && <div className="error-banner">{loadError ?? saveError}</div>}
      {!settings ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field-row">
            <FormPicker forms={forms} value={formBoarding} onChange={setFormBoarding} label="Boarding form" />
            <FormPicker forms={forms} value={formDayCare} onChange={setFormDayCare} label="Day Care form" />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '10px 0' }}>
            <input type="checkbox" checked={requirePhoto} onChange={(e) => setRequirePhoto(e.target.checked)} />
            Require a photo
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '10px 0' }}>
            <input type="checkbox" checked={requireSignature} onChange={(e) => setRequireSignature(e.target.checked)} />
            Require a signature
          </label>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', gap: 12 }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>}
          </div>
        </form>
      )}
    </div>
  );
}

function CheckOutFormCard() {
  const { settings, forms, error: loadError, refresh } = useBoardingWorkflowSettings();
  const [formBoarding, setFormBoarding] = useState('');
  const [formDayCare, setFormDayCare] = useState('');
  const [requireSignature, setRequireSignature] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setFormBoarding(settings.checkOutFormBoarding ?? '');
    setFormDayCare(settings.checkOutFormDayCare ?? '');
    setRequireSignature(settings.checkOutRequireSignature);
  }, [settings]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBoardingWorkflowSettings({
        checkOutFormBoarding: formBoarding || undefined,
        checkOutFormDayCare: formDayCare || undefined,
        checkOutRequireSignature: requireSignature,
      });
      setSaved(true);
      refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save check-out settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Check-out form</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        Completing this moves the booking to Checked out -- the invoice was already raised on confirmation, so this
        just marks the balance as due. Boarding and Day Care use their own forms.
      </p>
      {(loadError || saveError) && <div className="error-banner">{loadError ?? saveError}</div>}
      {!settings ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field-row">
            <FormPicker forms={forms} value={formBoarding} onChange={setFormBoarding} label="Boarding form" />
            <FormPicker forms={forms} value={formDayCare} onChange={setFormDayCare} label="Day Care form" />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '10px 0' }}>
            <input type="checkbox" checked={requireSignature} onChange={(e) => setRequireSignature(e.target.checked)} />
            Require a signature
          </label>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', gap: 12 }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>}
          </div>
        </form>
      )}
    </div>
  );
}

function IncidentReportFormCard() {
  const { settings, forms, error: loadError, refresh } = useBoardingWorkflowSettings();
  const [form, setForm] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setForm(settings.incidentReportForm ?? '');
  }, [settings]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBoardingWorkflowSettings({ incidentReportForm: form || null });
      setSaved(true);
      refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save incident report settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Incident report form</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        What staff fill in from a booking's Incident Reports card after any incident, near miss, illness, injury,
        escape or death. Starts as the "Incident Report" form, built from the paper form -- edit its questions in
        Settings &gt; Forms.
      </p>
      {(loadError || saveError) && <div className="error-banner">{loadError ?? saveError}</div>}
      {!settings ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field-row">
            <FormPicker forms={forms} value={form} onChange={setForm} label="Boarding & Day Care form" />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', gap: 12 }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>}
          </div>
        </form>
      )}
    </div>
  );
}

function CustomerRiskAssessmentFormCard() {
  const { settings, forms, error: loadError, refresh } = useBoardingWorkflowSettings();
  const [form, setForm] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setForm(settings.customerRiskAssessmentForm ?? '');
  }, [settings]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBoardingWorkflowSettings({ customerRiskAssessmentForm: form || null });
      setSaved(true);
      refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save customer risk assessment settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Customer risk assessment form</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        What staff fill in for a customer's dog(s) from Risk Assessments &gt; Customer Risk Assessments, or the
        customer's Forms tab. Starts as the "New Dog Intake Risk Assessment" form, built from the paper RA6 form --
        edit its questions in Settings &gt; Forms.
      </p>
      {(loadError || saveError) && <div className="error-banner">{loadError ?? saveError}</div>}
      {!settings ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field-row">
            <FormPicker forms={forms} value={form} onChange={setForm} label="Risk assessment form" />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', gap: 12 }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>}
          </div>
        </form>
      )}
    </div>
  );
}

// Every visit count/length/day type combination, 20 minute slots first.
const VISIT_MAPPING_FIELDS: { key: keyof VisitMapping; label: string }[] = VISIT_DURATIONS.flatMap((duration) =>
  (['1', '2'] as const).flatMap((visits) =>
    (['weekday', 'weekend', 'bank_holiday'] as const).map((dayType) => ({
      key: visitMappingKey(visits, duration, dayType),
      label: `${visits} Visit, ${duration} mins (${AVAILABILITY_LABELS[dayType]})`,
    })),
  ),
);

function VisitsCard() {
  return (
    <ProductMappingCard
      title="Visits"
      description="Maps each visit count and day type to the product used for it."
      fields={VISIT_MAPPING_FIELDS}
    />
  );
}

// Shared by Visits/Day Care/Boarding -- all three are just a different subset
// of fields on the same VisitMapping singleton, each mapping a service option
// to the catalog Product used for it.
function ProductMappingCard({
  title,
  description,
  fields,
}: {
  title: string;
  description: string;
  fields: { key: keyof VisitMapping; label: string }[];
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [mapping, setMapping] = useState<VisitMapping | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function refresh() {
    api
      .getVisitMapping()
      .then((m) => {
        setMapping(m);
        setValues(Object.fromEntries(fields.map(({ key }) => [key, m[key] ?? ''])));
      })
      .catch((err) => setError(err instanceof Error ? err.message : `Failed to load ${title.toLowerCase()}`));
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refresh, []);
  useEffect(() => {
    api.listProducts().then(setProducts).catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const patch = Object.fromEntries(fields.map(({ key }) => [key, values[key] || null]));
      await api.updateVisitMapping(patch);
      setSaved(true);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to save ${title.toLowerCase()}`);
    } finally {
      setSaving(false);
    }
  }

  if (!mapping) {
    return (
      <div className="card">
        <div className="empty-state">Loading…</div>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>{title}</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>{description}</p>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        {fields.map(({ key, label }) => (
          <div className="field" key={key}>
            <label>{label}</label>
            <select value={values[key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}>
              <option value="">No product selected</option>
              {products.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        ))}
        <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          {saved && (
            <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
          )}
        </div>
      </form>
    </div>
  );
}

// The message shown in the "Notes" section of the on-screen invoice/quote
// preview (InvoiceHtmlView.tsx/QuoteHtmlView.tsx) -- a separate card per
// document type since staff often want different wording (e.g. payment
// terms on an invoice vs a call-to-action on a quote), same reasoning as
// BankDetailsCard just above being invoice/quote-shared instead.
function NotesMessageCard({ kind }: { kind: 'invoice' | 'quote' }) {
  const field = kind === 'invoice' ? 'invoiceNotesMessage' : 'quoteNotesMessage';
  const [message, setMessage] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .getBusinessInfo()
      .then((info) => {
        setMessage(info[field]);
        setLoaded(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : `Failed to load the ${kind} message`));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBusinessInfo({ [field]: message });
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : `Failed to save the ${kind} message`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>{kind === 'invoice' ? 'Invoice Message' : 'Quote Message'}</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        Shown under "Notes" on the {kind} preview.
      </p>
      {error && <div className="error-banner">{error}</div>}
      {saveError && <div className="error-banner">{saveError}</div>}
      {!loaded ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field">
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {saved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

// Free text appended to the end of the staff app's price list PDF
// (mobile/lib/utils/price_list_pdf.dart) -- e.g. booking terms, what's
// included, or how to get in touch. Left blank, nothing is added.
function PriceListInformationCard() {
  const [text, setText] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .getBusinessInfo()
      .then((info) => {
        setText(info.priceListInformation ?? '');
        setLoaded(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load the price list information'));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBusinessInfo({ priceListInformation: text });
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save the price list information');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Price list Information</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        Added to the end of the price list PDF emailed from the staff app. Leave blank to add nothing.
      </p>
      {error && <div className="error-banner">{error}</div>}
      {saveError && <div className="error-banner">{saveError}</div>}
      {!loaded ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {saved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

function DocumentNumberingCard() {
  const [invoiceNumberTemplate, setInvoiceNumberTemplate] = useState('');
  const [invoiceNextNumber, setInvoiceNextNumber] = useState('1');
  const [quoteNumberTemplate, setQuoteNumberTemplate] = useState('');
  const [quoteNextNumber, setQuoteNextNumber] = useState('1');
  const [paymentNumberTemplate, setPaymentNumberTemplate] = useState('');
  const [paymentNextNumber, setPaymentNextNumber] = useState('1');
  const [creditNoteNumberTemplate, setCreditNoteNumberTemplate] = useState('');
  const [creditNoteNextNumber, setCreditNoteNextNumber] = useState('1');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .getBusinessInfo()
      .then((info) => {
        setInvoiceNumberTemplate(info.invoiceNumberTemplate);
        setInvoiceNextNumber(String(info.invoiceNextNumber));
        setQuoteNumberTemplate(info.quoteNumberTemplate);
        setQuoteNextNumber(String(info.quoteNextNumber));
        setPaymentNumberTemplate(info.paymentNumberTemplate);
        setPaymentNextNumber(String(info.paymentNextNumber));
        setCreditNoteNumberTemplate(info.creditNoteNumberTemplate);
        setCreditNoteNextNumber(String(info.creditNoteNextNumber));
        setLoaded(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load document numbering'));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBusinessInfo({
        invoiceNumberTemplate,
        invoiceNextNumber: Number(invoiceNextNumber) || 1,
        quoteNumberTemplate,
        quoteNextNumber: Number(quoteNextNumber) || 1,
        paymentNumberTemplate,
        paymentNextNumber: Number(paymentNextNumber) || 1,
        creditNoteNumberTemplate,
        creditNoteNextNumber: Number(creditNoteNextNumber) || 1,
      });
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save document numbering');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Document Numbering</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        Use <code>{'{year}'}</code> and <code>{'{seq}'}</code> as placeholders in the template. The next number
        updates automatically each time an invoice or quote is created — change it here to skip ahead or match an
        existing sequence.
      </p>
      {error && <div className="error-banner">{error}</div>}
      {saveError && <div className="error-banner">{saveError}</div>}
      {!loaded ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field-row">
            <div className="field">
              <label>Invoice Number Template</label>
              <input
                type="text"
                value={invoiceNumberTemplate}
                onChange={(e) => setInvoiceNumberTemplate(e.target.value)}
                placeholder="INV-{year}-{seq}"
              />
            </div>
            <div className="field">
              <label>Next Invoice Number</label>
              <input
                type="number"
                min="1"
                step="1"
                value={invoiceNextNumber}
                onChange={(e) => setInvoiceNextNumber(e.target.value)}
              />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Quote Number Template</label>
              <input
                type="text"
                value={quoteNumberTemplate}
                onChange={(e) => setQuoteNumberTemplate(e.target.value)}
                placeholder="QUO-{year}-{seq}"
              />
            </div>
            <div className="field">
              <label>Next Quote Number</label>
              <input
                type="number"
                min="1"
                step="1"
                value={quoteNextNumber}
                onChange={(e) => setQuoteNextNumber(e.target.value)}
              />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Payment ID Template</label>
              <input
                type="text"
                value={paymentNumberTemplate}
                onChange={(e) => setPaymentNumberTemplate(e.target.value)}
                placeholder="PAY-{year}-{seq}"
              />
            </div>
            <div className="field">
              <label>Next Payment ID</label>
              <input
                type="number"
                min="1"
                step="1"
                value={paymentNextNumber}
                onChange={(e) => setPaymentNextNumber(e.target.value)}
              />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Credit Note Number Template</label>
              <input
                type="text"
                value={creditNoteNumberTemplate}
                onChange={(e) => setCreditNoteNumberTemplate(e.target.value)}
                placeholder="CN-{year}-{seq}"
              />
            </div>
            <div className="field">
              <label>Next Credit Note Number</label>
              <input
                type="number"
                min="1"
                step="1"
                value={creditNoteNextNumber}
                onChange={(e) => setCreditNoteNextNumber(e.target.value)}
              />
            </div>
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {saved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

function BankDetailsCard() {
  const [bankName, setBankName] = useState('');
  const [sortCode, setSortCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .getBusinessInfo()
      .then((info) => {
        setBankName(info.bankName);
        setSortCode(info.sortCode);
        setAccountNumber(info.accountNumber);
        setLoaded(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load bank details'));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.updateBusinessInfo({ bankName, sortCode, accountNumber });
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save bank details');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Bank Details</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        Shown to customers on invoices so they know where to send payment.
      </p>
      {error && <div className="error-banner">{error}</div>}
      {saveError && <div className="error-banner">{saveError}</div>}
      {!loaded ? (
        <div className="empty-state">Loading…</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Bank Name</label>
            <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Sort Code</label>
              <input
                type="text"
                value={sortCode}
                onChange={(e) => setSortCode(e.target.value)}
                placeholder="00-00-00"
              />
            </div>
            <div className="field">
              <label>Account Number</label>
              <input type="text" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
            </div>
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {saved && (
              <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>Saved.</span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

function InvoiceTermsCard() {
  const [terms, setTerms] = useState<InvoiceTerm[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<InvoiceTerm | null>(null);
  const [deleting, setDeleting] = useState<InvoiceTerm | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function refresh() {
    api
      .listInvoiceTerms()
      .then(setTerms)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load invoice terms'));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteInvoiceTerm(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete term');
    } finally {
      setDeleteBusy(false);
    }
  }

  // Only one term can be default -- the backend already enforces that (clears
  // it off every other term), so a click here can always just set it true;
  // there's no case where we'd need to send false to unset a term as default
  // other than picking a different one instead.
  async function handleSetDefault(term: InvoiceTerm) {
    setError(null);
    try {
      await api.updateInvoiceTerm(term._id, {
        text: term.text,
        plusDays: term.endOfMonth ? null : (term.plusDays ?? null),
        endOfMonth: term.endOfMonth ?? false,
        isDefault: !term.isDefault,
      });
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update default term');
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Invoice Terms</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Standard terms staff can add to an invoice.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          Add term
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!terms || terms.length === 0 ? (
        <div className="empty-state">{terms === null ? 'Loading…' : 'No invoice terms yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Term</th>
              <th>Plus Days</th>
              <th>Default</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {terms.map((t) => (
              <tr key={t._id}>
                <td style={{ whiteSpace: 'pre-wrap' }}>{t.text}</td>
                <td>{t.endOfMonth ? 'End of month' : (t.plusDays ?? '—')}</td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!t.isDefault}
                    onChange={() => handleSetDefault(t)}
                    title="Applied to all new invoices and quotes"
                  />
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(t)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(t)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(showNew || editing) && (
        <EditInvoiceTermModal
          term={editing}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
          }}
          onSaved={() => {
            setShowNew(false);
            setEditing(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete invoice term?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>This removes this term.</p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete term'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function EditInvoiceTermModal({
  term,
  onClose,
  onSaved,
}: {
  term: InvoiceTerm | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [text, setText] = useState(term?.text ?? '');
  const [endOfMonth, setEndOfMonth] = useState(term?.endOfMonth ?? false);
  const [plusDays, setPlusDays] = useState(term?.plusDays != null ? String(term.plusDays) : '');
  const [isDefault, setIsDefault] = useState(term?.isDefault ?? false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const input = {
        text,
        endOfMonth,
        plusDays: endOfMonth ? null : plusDays === '' ? null : Number(plusDays),
        isDefault,
      };
      if (term) {
        await api.updateInvoiceTerm(term._id, input);
      } else {
        await api.createInvoiceTerm(input);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save term');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={term ? 'Edit invoice term' : 'Add invoice term'} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Term</label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            required
            autoFocus
            placeholder="e.g. Payment due within 14 days of invoice date."
          />
        </div>
        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
            <input type="checkbox" checked={endOfMonth} onChange={(e) => setEndOfMonth(e.target.checked)} />
            End of the month
          </label>
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            Always due on the last working day of the invoice's month, instead of a fixed number
            of days.
          </div>
        </div>
        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
            <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
            Default
          </label>
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            Applied automatically to all new invoices and quotes. Only one term can be the
            default — ticking this unticks it on any other term.
          </div>
        </div>
        {!endOfMonth && (
          <div className="field">
            <label>Plus Days</label>
            <input
              type="number"
              min="0"
              step="1"
              value={plusDays}
              onChange={(e) => setPlusDays(e.target.value)}
              placeholder="e.g. 14"
            />
            <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
              Days added to the invoice/quote date to work out its due date. Leave blank if this
              term shouldn't set a due date automatically.
            </div>
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : term ? 'Save term' : 'Add term'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

type ProductSortKey = 'productCode' | 'name' | 'description' | 'price';

function ProductsCard() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<ProductSortKey>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const importInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState<ParsedProductsCsv | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);

  function refresh() {
    api
      .listProducts()
      .then(setProducts)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load products'));
  }
  useEffect(refresh, []);

  function toggleSort(key: ProductSortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  const sortedProducts = products
    ? [...products].sort((a, b) => {
        const cmp =
          sortKey === 'price' ? a.price - b.price : (a[sortKey] ?? '').localeCompare(b[sortKey] ?? '');
        return sortDir === 'asc' ? cmp : -cmp;
      })
    : null;

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteProduct(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete product');
    } finally {
      setDeleteBusy(false);
    }
  }

  async function handleImportFile(file: File) {
    setImportError(null);
    setImportResult(null);
    setImporting(parseProductsCsv(await file.text()));
  }

  async function handleImport() {
    if (!importing) return;
    setImportBusy(true);
    setImportError(null);
    try {
      const { created, updated } = await api.importProducts(importing.products);
      setImporting(null);
      setImportResult(`Imported ${created} new and updated ${updated} existing product${updated === 1 ? '' : 's'}.`);
      refresh();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import products');
    } finally {
      setImportBusy(false);
    }
  }

  const existingCodes = new Set((products ?? []).map((p) => p.productCode));
  const importUpdates = importing ? importing.products.filter((p) => existingCodes.has(p.productCode)).length : 0;
  const importCreates = importing ? importing.products.length - importUpdates : 0;

  // Toggles whether a product shows on the staff app's Price List --
  // optimistic, reverting on failure (same pattern as the Forms visible
  // toggle).
  async function togglePriceList(p: Product) {
    const next = !(p.displayInPriceList ?? false);
    setProducts((prev) => (prev ?? []).map((x) => (x._id === p._id ? { ...x, displayInPriceList: next } : x)));
    try {
      await api.updateProduct(p._id, { displayInPriceList: next });
    } catch (err) {
      setProducts((prev) => (prev ?? []).map((x) => (x._id === p._id ? { ...x, displayInPriceList: !next } : x)));
      setError(err instanceof Error ? err.message : 'Failed to update the price list flag');
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Products</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            A reusable catalog of products and services for invoices and quotes.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <ActionsMenu
            items={[
              {
                label: 'Export to CSV',
                onClick: () => downloadProductsCsv(products ?? []),
                disabled: !products || products.length === 0,
              },
              { label: 'Import from CSV', onClick: () => importInputRef.current?.click() },
            ]}
          />
          <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
            Add product
          </button>
        </div>
        <input
          ref={importInputRef}
          type="file"
          accept=".csv,text/csv"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleImportFile(file);
          }}
        />
      </div>
      {error && <div className="error-banner">{error}</div>}
      {importResult && <div className="success-banner">{importResult}</div>}
      {!products || products.length === 0 ? (
        <div className="empty-state">{products === null ? 'Loading…' : 'No products yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <SortableTh label="Product Code" sortKey="productCode" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
              <SortableTh label="Name" sortKey="name" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
              <SortableTh label="Description" sortKey="description" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
              <SortableTh label="Price" sortKey="price" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
              <th>Availability</th>
              <th>Price List</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sortedProducts!.map((p) => (
              <tr key={p._id}>
                <td>{p.productCode}</td>
                <td>{p.name}</td>
                <td>{p.description || '—'}</td>
                <td>£{p.price.toFixed(2)}</td>
                <td>{p.availability ? AVAILABILITY_LABELS[p.availability] : '—'}</td>
                <td>
                  <input
                    type="checkbox"
                    title="Display in Price List"
                    checked={p.displayInPriceList ?? false}
                    onChange={() => togglePriceList(p)}
                  />
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(p)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(p)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(showNew || editing) && (
        <EditProductModal
          product={editing}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
          }}
          onSaved={() => {
            setShowNew(false);
            setEditing(null);
            refresh();
          }}
        />
      )}

      {importing && (
        <Modal title="Import products from CSV" onClose={() => setImporting(null)}>
          {importError && <div className="error-banner">{importError}</div>}
          {importing.errors.length > 0 && (
            <div className="error-banner">
              {importing.products.length > 0 ? 'These rows will be skipped:' : 'Nothing can be imported:'}
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {importing.errors.map((msg) => (
                  <li key={msg}>{msg}</li>
                ))}
              </ul>
            </div>
          )}
          {importing.products.length > 0 && (
            <p>
              This will add <strong>{importCreates}</strong> new product{importCreates === 1 ? '' : 's'} and overwrite{' '}
              <strong>{importUpdates}</strong> existing product{importUpdates === 1 ? '' : 's'} with the same product code.
              Products not in the file are left as they are.
            </p>
          )}
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setImporting(null)}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={handleImport}
              disabled={importBusy || importing.products.length === 0}
            >
              {importBusy ? 'Importing…' : `Import ${importing.products.length} product${importing.products.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </Modal>
      )}

      {deleting && (
        <Modal title="Delete product?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes <strong>{deleting.name}</strong> from the product catalog.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete product'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function EditProductModal({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [productCode, setProductCode] = useState(product?.productCode ?? '');
  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [price, setPrice] = useState(String(product?.price ?? 0));
  const [availability, setAvailability] = useState<ProductAvailability | ''>(product?.availability ?? '');
  const [displayInPriceList, setDisplayInPriceList] = useState(product?.displayInPriceList ?? false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const input = {
        productCode,
        name,
        description: description || undefined,
        price: Number(price) || 0,
        availability: availability || null,
        displayInPriceList,
      };
      if (product) {
        await api.updateProduct(product._id, input);
      } else {
        await api.createProduct(input);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={product ? 'Edit product' : 'Add product'} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Product Code</label>
          <input type="text" value={productCode} onChange={(e) => setProductCode(e.target.value)} required autoFocus />
        </div>
        <div className="field">
          <label>Name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="field">
          <label>Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </div>
        <div className="field">
          <label>Price (£)</label>
          <input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
        </div>
        <div className="field">
          <label>Availability</label>
          <select value={availability} onChange={(e) => setAvailability(e.target.value as ProductAvailability | '')}>
            <option value="">No restriction</option>
            <option value="weekday">Weekday</option>
            <option value="weekend">Weekend</option>
            <option value="bank_holiday">Bank Holiday</option>
          </select>
        </div>
        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
            <input
              type="checkbox"
              checked={displayInPriceList}
              onChange={(e) => setDisplayInPriceList(e.target.checked)}
            />
            Display in Price List
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : product ? 'Save product' : 'Add product'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function BankHolidaysCard() {
  const [bankHolidays, setBankHolidays] = useState<BankHoliday[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<BankHoliday | null>(null);
  const [deleting, setDeleting] = useState<BankHoliday | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function refresh() {
    api
      .listBankHolidays()
      .then(setBankHolidays)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load bank holidays'));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteBankHoliday(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete bank holiday');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Bank Holidays</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Dates treated as Bank Holiday for Bank-Holiday-restricted products (see Products above).
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          Add bank holiday
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!bankHolidays || bankHolidays.length === 0 ? (
        <div className="empty-state">{bankHolidays === null ? 'Loading…' : 'No bank holidays yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Date</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {bankHolidays.map((h) => (
              <tr key={h._id}>
                <td>{h.name}</td>
                <td>{new Date(h.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</td>
                <td>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(h)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(h)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(showNew || editing) && (
        <EditBankHolidayModal
          bankHoliday={editing}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
          }}
          onSaved={() => {
            setShowNew(false);
            setEditing(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete bank holiday?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes <strong>{deleting.name}</strong> from the bank holiday list.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete bank holiday'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function EditBankHolidayModal({
  bankHoliday,
  onClose,
  onSaved,
}: {
  bankHoliday: BankHoliday | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(bankHoliday?.name ?? '');
  const [date, setDate] = useState(bankHoliday?.date.slice(0, 10) ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const input = { name, date };
      if (bankHoliday) {
        await api.updateBankHoliday(bankHoliday._id, input);
      } else {
        await api.createBankHoliday(input);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save bank holiday');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={bankHoliday ? 'Edit bank holiday' : 'Add bank holiday'} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder="e.g. Christmas Day" />
        </div>
        <div className="field">
          <label>Date</label>
          <DateInput value={date} onChange={setDate} required />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : bankHoliday ? 'Save bank holiday' : 'Add bank holiday'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AnnualLeaveCard() {
  const [annualLeave, setAnnualLeave] = useState<AnnualLeave[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<AnnualLeave | null>(null);
  const [deleting, setDeleting] = useState<AnnualLeave | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function refresh() {
    api
      .listAnnualLeave()
      .then(setAnnualLeave)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load annual leave'));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteAnnualLeave(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete annual leave');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Annual Leave</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Date ranges blocked off on the Bookings calendar -- staff can't add a walk, visit, or appointment on
            these days.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          Add annual leave
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!annualLeave || annualLeave.length === 0 ? (
        <div className="empty-state">{annualLeave === null ? 'Loading…' : 'No annual leave set.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Dates</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {annualLeave.map((a) => (
              <tr key={a._id}>
                <td>{a.name}</td>
                <td>
                  {new Date(a.startDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                  {' – '}
                  {new Date(a.endDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(a)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(a)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(showNew || editing) && (
        <EditAnnualLeaveModal
          annualLeave={editing}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
          }}
          onSaved={() => {
            setShowNew(false);
            setEditing(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete annual leave?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes <strong>{deleting.name}</strong> and unblocks those dates on the Bookings
            calendar.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete annual leave'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function EditAnnualLeaveModal({
  annualLeave,
  onClose,
  onSaved,
}: {
  annualLeave: AnnualLeave | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(annualLeave?.name ?? '');
  const [startDate, setStartDate] = useState(annualLeave?.startDate.slice(0, 10) ?? '');
  const [endDate, setEndDate] = useState(annualLeave?.endDate.slice(0, 10) ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (endDate < startDate) {
      setError('End date must be on or after the start date.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const input = { name, startDate, endDate };
      if (annualLeave) {
        await api.updateAnnualLeave(annualLeave._id, input);
      } else {
        await api.createAnnualLeave(input);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save annual leave');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={annualLeave ? 'Edit annual leave' : 'Add annual leave'} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder="e.g. Christmas Break" />
        </div>
        <div className="field-row">
          <div className="field">
            <label>Start Date</label>
            <DateInput value={startDate} onChange={setStartDate} required />
          </div>
          <div className="field">
            <label>End Date</label>
            <DateInput value={endDate} onChange={setEndDate} required />
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : annualLeave ? 'Save annual leave' : 'Add annual leave'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function FinancialTab() {
  return (
    <div>
      <BankAccountsCard />
      <PaymentMethodsCard />
      <NamedListCard
        title="Expense Categories"
        description="Shown as options when staff record an expense on the Financial page."
        itemNoun="expense category"
        itemNounPlural="expense categories"
        namePlaceholder="e.g. Insurance"
        list={api.listExpenseCategories}
        create={api.createExpenseCategory}
        update={api.updateExpenseCategory}
        remove={api.deleteExpenseCategory}
      />
      <NamedListCard
        title="Vendors"
        description="Shown as Payee options when staff record an expense on the Financial page."
        itemNoun="vendor"
        namePlaceholder="e.g. Acme Pet Supplies"
        list={api.listVendors}
        create={api.createVendor}
        update={api.updateVendor}
        remove={api.deleteVendor}
      />
    </div>
  );
}

function BankAccountsCard() {
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [viewing, setViewing] = useState<BankAccount | null>(null);
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [deleting, setDeleting] = useState<BankAccount | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function refresh() {
    api
      .listBankAccounts()
      .then(setAccounts)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load bank accounts'));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteBankAccount(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this bank account');
    } finally {
      setDeleteBusy(false);
    }
  }

  // Only one account can be default -- the backend already enforces that
  // (clears it off every other account), so a click here can always just set
  // it true; there's no case where we'd need to send false to unset an
  // account as default other than picking a different one instead.
  async function handleSetDefault(account: BankAccount) {
    setError(null);
    try {
      await api.updateBankAccount(account._id, {
        type: account.type,
        name: account.name,
        sortCode: account.sortCode,
        accountNumber: account.accountNumber,
        isDefault: !account.isDefault,
      });
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update default account');
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Bank Accounts</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Balance updates automatically from recorded payments, expenses, and credit notes.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          Create new
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!accounts || accounts.length === 0 ? (
        <div className="empty-state">{accounts === null ? 'Loading…' : 'No bank accounts yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Account Name</th>
              <th>Sort Code</th>
              <th>Account Number</th>
              <th>Balance</th>
              <th>Default</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => {
              const balance = a.currentBalance ?? 0;
              return (
              <tr key={a._id} onClick={() => setViewing(a)}>
                <td>{bankAccountTypeLabel(a.type)}</td>
                <td>{a.name}</td>
                <td>{a.sortCode}</td>
                <td>{a.accountNumber}</td>
                <td style={{ fontWeight: 700, color: balance < 0 ? 'var(--error)' : 'var(--brand-green)' }}>
                  £{balance.toFixed(2)}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={!!a.isDefault}
                    onChange={() => handleSetDefault(a)}
                    title="Pre-selected on all new expenses"
                  />
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(a)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(a)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {viewing && (
        <ViewBankAccountModal account={viewing} onClose={() => setViewing(null)} onAccountUpdated={refresh} />
      )}

      {(showNew || editing) && (
        <BankAccountModal
          account={editing}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
          }}
          onSaved={() => {
            setShowNew(false);
            setEditing(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete bank account?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes <strong>{deleting.name}</strong>.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// Bespoke rather than a NamedListCard (which only handles plain { name }
// items) because a payment method also carries isDefault -- same reasoning
// as InvoiceTermsCard, whose Default column this mirrors.
function PaymentMethodsCard() {
  const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<PaymentMethod | null>(null);
  const [deleting, setDeleting] = useState<PaymentMethod | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function refresh() {
    api
      .listPaymentMethods()
      .then(setMethods)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load payment methods'));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deletePaymentMethod(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this payment method');
    } finally {
      setDeleteBusy(false);
    }
  }

  // Only one method can be default -- the backend already enforces that
  // (clears it off every other method), so a click here can always just set
  // it true; there's no case where we'd need to send false to unset a
  // method as default other than picking a different one instead.
  async function handleSetDefault(method: PaymentMethod) {
    setError(null);
    try {
      await api.updatePaymentMethod(method._id, { name: method.name, isDefault: !method.isDefault });
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update default payment method');
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Payment Methods</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Shown as options when staff record a payment against an invoice, or an expense.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          Create new
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!methods || methods.length === 0 ? (
        <div className="empty-state">{methods === null ? 'Loading…' : 'No payment methods yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Default</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {methods.map((m) => (
              <tr key={m._id}>
                <td>{m.name}</td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!m.isDefault}
                    onChange={() => handleSetDefault(m)}
                    title="Pre-selected on all new expenses"
                  />
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(m)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(m)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(showNew || editing) && (
        <EditPaymentMethodModal
          method={editing}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
          }}
          onSaved={() => {
            setShowNew(false);
            setEditing(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete payment method?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>This removes this payment method.</p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete method'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function EditPaymentMethodModal({
  method,
  onClose,
  onSaved,
}: {
  method: PaymentMethod | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(method?.name ?? '');
  const [isDefault, setIsDefault] = useState(method?.isDefault ?? false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const input = { name, isDefault };
      if (method) {
        await api.updatePaymentMethod(method._id, input);
      } else {
        await api.createPaymentMethod(input);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save this payment method');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={method ? 'Edit payment method' : 'New payment method'} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Bank Transfer"
            required
            autoFocus
          />
        </div>
        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              style={{ width: 'auto' }}
            />
            Default method
          </label>
          <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>
            Pre-selected on all new expenses.
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : method ? 'Save changes' : 'Create method'}
          </button>
        </div>
      </form>
    </Modal>
  );
}


// Settings > Notifications: the global push/notification preferences, mirroring
// the mobile app's Notifications page (backed by /settings/notifications).
const LEAD_OPTIONS: { value: number; label: string }[] = [
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 45, label: '45 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 120, label: '2 hours before' },
  { value: 180, label: '3 hours before' },
];

function NotificationsSettingsTab() {
  const [settings, setSettings] = useState<api.NotificationSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .getNotificationSettings()
      .then(setSettings)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load notification settings'));
  }, []);

  async function save(patch: Partial<api.NotificationSettings>) {
    if (!settings) return;
    const previous = settings;
    setSettings({ ...settings, ...patch });
    setSaving(true);
    setError(null);
    try {
      const saved = await api.updateNotificationSettings(patch);
      setSettings(saved);
    } catch (err) {
      setSettings(previous);
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  if (error && !settings) return <div className="card"><div className="error-banner">{error}</div></div>;
  if (!settings) return <div className="card"><div className="empty-state">Loading…</div></div>;

  const toggle = (label: string, hint: string, key: keyof api.NotificationSettings, extra?: ReactNode) => (
    <div className="field">
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
        <input
          type="checkbox"
          checked={settings[key] as boolean}
          onChange={(e) => save({ [key]: e.target.checked } as Partial<api.NotificationSettings>)}
          style={{ width: 'auto' }}
        />
        {label}
      </label>
      <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: 4 }}>{hint}</div>
      {extra}
    </div>
  );

  return (
    <div className="card">
      <h2>Notifications</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
        Applies to everyone — notifications also go to all staff devices signed in to the mobile app.
      </p>
      {error && <div className="error-banner">{error}</div>}

      <div className="section-title">Customers</div>
      {toggle('Customer activated', 'When a customer moves from Pending to Active', 'customerActivated')}
      {toggle('Customer updating forms', 'When a customer updates their details in the customer app', 'customerUpdated')}
      {toggle('Customer adding/updating a pet', 'When a customer adds a new pet or edits one in the customer app', 'customerPetUpdated')}

      <div className="section-title">Forms</div>
      {toggle('Form submitted', 'When a customer submits a form sent to them, including pre-boarding forms', 'formSubmitted')}
      {toggle(
        'Pre-check-in completed',
        'When a customer completes the pre-check-in form for a boarding or day care booking',
        'preCheckInCompleted',
      )}

      <div className="section-title">Bookings</div>
      {toggle(
        'Appointment reminders',
        'Remind before an appointment starts',
        'appointmentReminders',
        settings.appointmentReminders ? (
          <div style={{ marginTop: 8, marginLeft: 24 }}>
            <select
              value={settings.appointmentLeadMinutes}
              onChange={(e) => save({ appointmentLeadMinutes: Number(e.target.value) })}
            >
              {LEAD_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        ) : null,
      )}
      {toggle(
        'Daily digest',
        "A summary of the day's bookings",
        'dailyDigest',
        settings.dailyDigest ? (
          <div style={{ marginTop: 8, marginLeft: 24 }}>
            <input
              type="time"
              lang="en-GB"
              value={settings.dailyDigestTime}
              onChange={(e) => save({ dailyDigestTime: e.target.value })}
            />
            <TimeReadout value={settings.dailyDigestTime} />
          </div>
        ) : null,
      )}

      <div className="section-title">Invoices</div>
      {toggle('Invoice overdue', 'The day after an unpaid invoice\'s due date', 'invoicesOverdue')}
      {toggle('Invoice read', 'When a customer opens an invoice', 'invoicesRead')}

      <div className="section-title">Checklists</div>
      {toggle(
        'Checklist due soon',
        "An hour before a day's checklist complete-by time, if it still has unticked items",
        'checklistReminders',
      )}

      {saving && <div style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>Saving…</div>}
    </div>
  );
}
