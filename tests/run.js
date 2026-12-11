import GLib from 'gi://GLib';
import System from 'system';

import {succeeds} from '../lib/command.js';
import {validate} from '../lib/config.js';

let failures = 0;

function check(name, passed) {
    print(`${passed ? 'ok  ' : 'FAIL'} ${name}`);
    failures += passed ? 0 : 1;
}

function rejects(entry) {
    try {
        validate(entry);
        return false;
    } catch {
        return true;
    }
}

check('device button', validate({title: 'a', entity: 'switch.plug'}).entity === 'switch.plug');
check('default icon', validate({title: 'a', on: 'true'}).icon === 'system-run-symbolic');
check('drops empty fields', !('off' in validate({title: 'a', on: 'true', off: ''})));
check('rejects missing name', rejects({on: 'true'}));
check('rejects bad entity', rejects({title: 'a', entity: 'switch.a; rm'}));
check('rejects check without off', rejects({title: 'a', on: 'true', status: 'true'}));

const loop = new GLib.MainLoop(null, false);
(async () => {
    check('exit 0 is success', await succeeds('true'));
    check('non-zero is failure', !await succeeds('false'));
    loop.quit();
})().catch(error => {
    check(error.message, false);
    loop.quit();
});
loop.run();

System.exit(failures ? 1 : 0);
