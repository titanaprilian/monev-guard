import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it, vi } from 'vitest';
import { Route } from '@/routes/form';

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (config: unknown) => config,
}));

describe('Form route component', () => {
  it('renders ExampleForm inside the form route', () => {
    const FormComponent = (Route as unknown as { component: React.FC })
      .component;
    renderWithProviders(<FormComponent />);

    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeInTheDocument();
  });
});
