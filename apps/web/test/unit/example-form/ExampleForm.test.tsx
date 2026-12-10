import '@testing-library/jest-dom';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExampleForm } from '@/modules/example-form';

describe('ExampleForm', () => {
  it('exposes aria-invalid and aria-describedby on validation failure', async () => {
    const user = userEvent.setup();
    render(<ExampleForm />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email');

    expect(nameInput).toHaveAttribute('aria-invalid', 'false');
    expect(emailInput).toHaveAttribute('aria-invalid', 'false');

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    const nameError = await screen.findByText(
      'Name must be at least 3 characters'
    );
    const emailError = await screen.findByText('Enter a valid email address');

    expect(nameError).toBeInTheDocument();
    expect(emailError).toBeInTheDocument();

    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(nameInput).toHaveAttribute('aria-describedby', nameError.id);
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(emailInput).toHaveAttribute('aria-describedby', emailError.id);
  });

  it('displays submitted values when valid and resets the form cleanly', async () => {
    const user = userEvent.setup();
    render(<ExampleForm />);

    const nameInput = screen.getByLabelText('Name');
    const emailInput = screen.getByLabelText('Email');

    await user.type(nameInput, 'Jane Doe');
    await user.type(emailInput, 'jane@example.com');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('Valid submission')).toBeInTheDocument();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('jane@example.com')).toBeInTheDocument();

    const resetButton = screen.getByRole('button', { name: /reset form/i });
    await user.click(resetButton);

    expect(screen.queryByText('Valid submission')).not.toBeInTheDocument();
    expect(nameInput).toHaveValue('');
    expect(emailInput).toHaveValue('');
    expect(nameInput).toHaveAttribute('aria-invalid', 'false');
    expect(emailInput).toHaveAttribute('aria-invalid', 'false');
  });
});
