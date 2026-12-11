import { it } from 'vitest'
import { householdArea } from '../support/household-room'
it('ids', async () => { console.log('IDS ' + (await householdArea()).items('en').map((i) => `${i.id}:${(i as {spec?:{parts:unknown[]}}).spec?.parts.length}`).join(' ')) })
