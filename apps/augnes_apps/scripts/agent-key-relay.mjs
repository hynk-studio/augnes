// The host gets only stdio and the private socket for this session.
import { connect } from 'node:net';
import path from 'node:path';

if (process.argv.length !== 3 || !path.isAbsolute(process.argv[2])) process.exit(1);
const socket = connect(process.argv[2]);
socket.on('error', () => {
  process.exitCode = 1;
});
socket.on('close', () => process.stdin.pause());
process.stdin.pipe(socket).pipe(process.stdout);
