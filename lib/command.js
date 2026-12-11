import Gio from 'gi://Gio';

const TIMEOUT_SECONDS = '10';

export function succeeds(command, cancellable = null) {
    return new Promise((resolve, reject) => {
        // coreutils timeout, so an unreachable device can't leave the button stuck
        const proc = Gio.Subprocess.new(
            ['timeout', TIMEOUT_SECONDS, 'sh', '-c', command],
            Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE);

        proc.wait_async(cancellable, (source, result) => {
            try {
                source.wait_finish(result);
                resolve(source.get_successful());
            } catch (error) {
                reject(error);
            }
        });
    });
}
