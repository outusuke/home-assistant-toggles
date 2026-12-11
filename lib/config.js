const DEFAULT_ICON = 'system-run-symbolic';
const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;

export function validate(entry) {
    const {title, entity, on, off, status, icon = DEFAULT_ICON} = entry;
    if (!title?.trim())
        throw new Error('Give the button a name');
    if (entity !== undefined) {
        if (!ENTITY.test(entity))
            throw new Error('Choose a device');
        return {title, entity, icon};
    }
    if (!on?.trim())
        throw new Error('Enter a command to run');
    if (status && !off)
        throw new Error('A check command also needs a turn off command');
    const optional = Object.entries({off, status}).filter(([, value]) => value);
    return {title, on, icon, ...Object.fromEntries(optional)};
}
