import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QualificationForm } from '@/presentation/components/forms/QualificationForm';
import { ConsultationClient } from '@/app/consultation/ConsultationClient';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe('form error announcements', () => {
  it('wires invalid QualificationForm step 3 fields to their error nodes via aria-describedby', () => {
    render(<QualificationForm />);

    const companyInput = screen.getByLabelText(/company \/ brand name/i);
    fireEvent.change(companyInput, { target: { value: 'Sterling Holdings' } });
    fireEvent.click(screen.getByRole('button', { name: /next: diagnostic focus/i }));
    fireEvent.click(screen.getByRole('button', { name: /next: executive details/i }));

    const consentCheckbox = document.getElementById('consent-checkbox') as HTMLInputElement;
    if (consentCheckbox?.checked) {
      fireEvent.click(consentCheckbox);
    }

    fireEvent.click(screen.getByRole('button', { name: /submit strategic request/i }));

    const clientNameInput = screen.getByLabelText(/executive full name/i) as HTMLInputElement;
    const emailInput = screen.getByLabelText(/direct corporate email/i) as HTMLInputElement;

    for (const control of [clientNameInput, emailInput, consentCheckbox]) {
      expect(control.getAttribute('aria-invalid')).toBe('true');
      const describedBy = control.getAttribute('aria-describedby');
      expect(describedBy).toBeTruthy();
      for (const id of describedBy!.split(/\s+/)) {
        expect(document.getElementById(id)).not.toBeNull();
      }
    }
  });

  it('wires invalid ConsultationClient custom slot fields to error nodes via aria-describedby', () => {
    render(<ConsultationClient />);

    const consentCheckbox = document.getElementById('custom-consent') as HTMLInputElement;
    if (consentCheckbox?.checked) {
      fireEvent.click(consentCheckbox);
    }

    const submitBtn = screen.getByRole('button', { name: /request custom briefing time/i });
    fireEvent.click(submitBtn);

    for (const id of ['custom-name', 'custom-email', 'custom-phone', 'custom-times', 'custom-consent']) {
      const control = document.getElementById(id)!;
      expect(control.getAttribute('aria-invalid')).toBe('true');
      const describedBy = control.getAttribute('aria-describedby');
      expect(describedBy).toBeTruthy();
      expect(document.getElementById(describedBy!)).not.toBeNull();
    }
  });
});

