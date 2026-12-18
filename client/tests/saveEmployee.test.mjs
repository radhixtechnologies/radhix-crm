import test from 'node:test';
import assert from 'node:assert/strict';
import { saveEmployee } from '../src/services/saveEmployee.mjs';

test('an accepted employee update still fails if the linked name did not persist', async () => {
  const api = {
    put: async () => ({ data: { success: true } }),
    get: async () => ({ data: { success: true, data: { user: { name: 'Old' } } } }),
  };
  await assert.rejects(saveEmployee(api, 'emp', { name: 'New' }), /did not save/);
});

test('profile uses the fresh account after renaming and normalizing email', async () => {
  const user = { name: 'Updated', email: 'new@example.org' };
  const api = {
    put: async () => ({ data: { success: true } }),
    get: async path => {
      assert.equal(path, '/employees/emp');
      return { data: { success: true, data: { user } } };
    },
  };
  const response = await saveEmployee(api, 'emp', { name: 'Updated', email: 'NEW@example.org' });
  assert.equal(response.data.data.user, user);
});
