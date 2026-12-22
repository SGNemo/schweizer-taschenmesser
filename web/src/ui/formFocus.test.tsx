// @vitest-environment jsdom
import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Button, Form, TextField } from '@/ui';

function Editor() {
  const [error, setError] = useState('');
  return (
    <Form onSubmit={() => setError('Bitte ausfüllen')}>
      <TextField label="Notiz" />
      <TextField label="Name" error={error} />
      <Button type="submit">Speichern</Button>
    </Form>
  );
}

it('a save refused by a field’s own check moves the focus into that field', async () => {
  render(<Editor />);
  const save = screen.getByRole('button', { name: 'Speichern' });
  save.focus();
  fireEvent.click(save);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Name')));
});
