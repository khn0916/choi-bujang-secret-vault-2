import { respondToAlert } from '../response.mjs';
import { decide } from './decide.mjs';

export { decideWithXdr } from '../response.mjs';
export const respond = (alert, options) => respondToAlert('web-injection', decide, alert, options);
