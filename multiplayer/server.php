<?php
// Lets the visitors of /eureka/ see each other ride. A page connects over a WebSocket and says which year it shows.
// Whoever rides there reports a place about ten times a second, and everyone else in that year is told.
//
//     php multiplayer/server.php localhost:9000
//
// Nobody has a name. A ride is a random number, a kind, a color and a place. It is forgotten when it ends, and
// nothing is written down. docs/eureka.md describes the messages and docs/deployment.md the deployment.

const PATH = '/eureka/live';
const VISITORS = 200;  // pages at once. stream_select can't watch more than about 1,000 connections
const RIDES = 16;      // in one year, so that a phone can draw them all
const MESSAGE = 512;   // bytes in the longest message a page may send
const TICK = .04;      // seconds between two rounds of news
const SILENCE = 4;     // seconds until a ride that isn't reported any more is over
const PATIENCE = 40;   // seconds until a page that says nothing at all has gone. It speaks up every 15

function now(): float
{
    return hrtime(true) / 1e9;
}

/** One WebSocket frame, a text unless `kind` says otherwise. */
function frame(string $data, int $kind = 1): string
{
    $length = strlen($data);
    $size = $length < 126 ? chr($length) : ($length < 65536 ? "\x7e" . pack('n', $length) : "\x7f" . pack('J', $length));
    return chr(0x80 | $kind) . $size . $data;
}

/**
 * Is this a ride as the page describes one: kind, color, time, east, south, heading, speed and steering?
 * The last five have limits, because everyone else's page draws them. Too much steering gives a horse a very long neck.
 */
function isRide(mixed $ride): bool
{
    if (!is_array($ride) || !array_is_list($ride) || count($ride) !== 8) {
        return false;
    }
    [$kind, $color, $time] = $ride;
    foreach ([20000, 20000, 4, 400, 1] as $i => $most) {
        $number = $ride[$i + 3];
        if (!is_int($number) && !is_float($number) || abs($number) > $most) {
            return false;
        }
    }
    return is_string($kind) && preg_match('/^[a-z0-9]{1,12}$/D', $kind)
        && is_int($color) && $color >= 0 && $color <= 0xffffff
        && is_int($time) && $time >= 0 && $time < 2 ** 40;
}

/** One open page. */
final class Visitor
{
    public string $in = '';       // what has arrived and isn't read yet
    public string $out = '';      // what is still to be sent
    public string $message = '';  // a message that comes in several frames
    public bool $open = false;    // has the WebSocket been set up?
    public bool $leaving = false; // hang up once everything is sent
    public ?int $year = null;
    public ?array $ride = null;   // its number, then what isRide() describes
    public float $reported = 0;
    public float $heard;
    public float $credit = 100;   // frames it may still send. It earns 20 a second

    /** @param resource $socket */
    public function __construct(public readonly int $id, public readonly mixed $socket)
    {
        $this->heard = now();
    }

    public function say(array $message): void
    {
        $this->out .= frame(json_encode($message));
    }

    public function dismiss(int $code): void
    {
        $this->out .= frame(pack('n', $code), 8);
        $this->leaving = true;
    }
}

final class Server
{
    /** @var array<int, Visitor> */
    private array $visitors = [];
    /** For each year, the visitors whose rides have moved, and the numbers of the rides that are over with their riders. */
    private array $news = [];

    /** @param resource $door */
    public function __construct(private readonly mixed $door)
    {
    }

    public function run(): never
    {
        $told = $swept = now();
        while (true) {
            $read = [$this->door];
            $write = [];
            foreach ($this->visitors as $id => $visitor) {
                if (!$visitor->leaving) {
                    $read[$id] = $visitor->socket;
                }
                if ($visitor->out !== '') {
                    $write[$id] = $visitor->socket;
                }
            }
            $wait = $this->news ? max(0, $told + TICK - now()) : 1;
            $none = null;
            if (@stream_select($read, $write, $none, 0, (int) ($wait * 1e6)) === false) {
                usleep(10_000); // interrupted by a signal
                continue;
            }
            foreach ($read as $id => $socket) {
                $socket === $this->door ? $this->admit() : $this->read($this->visitors[$id]);
            }
            $this->sweep(now() - $swept);
            $swept = now();
            if ($this->news && $swept >= $told + TICK) {
                $this->tell();
                $told = $swept;
            }
            foreach ($this->visitors as $visitor) {
                $this->send($visitor);
            }
        }
    }

    private function admit(): void
    {
        $socket = @stream_socket_accept($this->door, 0);
        if (!$socket) {
            return;
        }
        if (count($this->visitors) >= VISITORS * 2) {
            fclose($socket);
            return;
        }
        stream_set_blocking($socket, false);
        $id = get_resource_id($socket);
        $this->visitors[$id] = new Visitor($id, $socket);
    }

    private function drop(Visitor $visitor): void
    {
        $this->dismount($visitor);
        unset($this->visitors[$visitor->id]);
        fclose($visitor->socket);
    }

    private function read(Visitor $visitor): void
    {
        $data = @fread($visitor->socket, 8192);
        if ($data === '' || $data === false) {
            if (feof($visitor->socket)) {
                $this->drop($visitor);
            }
            return;
        }
        $visitor->heard = now();
        $visitor->in .= $data;
        if (!$visitor->open) {
            $this->greet($visitor);
        }
        while ($visitor->open && !$visitor->leaving && $this->unpack($visitor));
    }

    private function send(Visitor $visitor): void
    {
        if ($visitor->out !== '') {
            $sent = @fwrite($visitor->socket, $visitor->out);
            if ($sent === false) {
                $this->drop($visitor);
                return;
            }
            $visitor->out = substr($visitor->out, $sent);
        }
        if ($visitor->leaving && $visitor->out === '') {
            $this->drop($visitor);
        }
    }

    /** Hang up on whoever has gone quiet or can't keep up. */
    private function sweep(float $elapsed): void
    {
        foreach ($this->visitors as $visitor) {
            $visitor->credit = min(100, $visitor->credit + 20 * $elapsed);
            $quiet = now() - $visitor->heard;
            if ($quiet > ($visitor->open && !$visitor->leaving ? PATIENCE : 10) || strlen($visitor->out) > 65536) {
                $this->drop($visitor);
            } elseif ($visitor->ride && now() - $visitor->reported > SILENCE) {
                $this->dismount($visitor);
            }
        }
    }

    /** Answer the HTTP request that opens a WebSocket. The health check asks for / and gets a plain reply. */
    private function greet(Visitor $visitor): void
    {
        $end = strpos($visitor->in, "\r\n\r\n");
        if ($end === false) {
            if (strlen($visitor->in) > 16384) {
                $this->drop($visitor);
            }
            return;
        }
        $lines = explode("\r\n", substr($visitor->in, 0, $end));
        $visitor->in = substr($visitor->in, $end + 4);
        [$method, $path] = explode(' ', array_shift($lines)) + ['', ''];
        $headers = [];
        foreach ($lines as $line) {
            [$name, $value] = explode(':', $line, 2) + ['', ''];
            $headers[strtolower($name)] = trim($value);
        }
        $header = fn($name) => $headers[$name] ?? '';
        $key = $header('sec-websocket-key');
        // Only the site's own pages may connect. The port is ignored, because a local preview uses two.
        $host = parse_url('//' . $header('host'), PHP_URL_HOST);
        $origin = parse_url($header('origin'), PHP_URL_HOST);

        $status = match (true) {
            $path === '/' => '200 OK',
            $path !== PATH => '404 Not Found',
            $method !== 'GET' || strtolower($header('upgrade')) !== 'websocket' || $header('sec-websocket-version') !== '13'
                || strlen(base64_decode($key)) !== 16 => '400 Bad Request',
            !$host || $origin !== $host => '403 Forbidden',
            count(array_filter($this->visitors, fn($other) => $other->open)) >= VISITORS => '503 Service Unavailable',
            default => null,
        };
        if ($status) {
            $visitor->out = "HTTP/1.1 $status\r\nConnection: close\r\nContent-Length: 0\r\n\r\n";
            $visitor->leaving = true;
            return;
        }
        $accept = base64_encode(sha1($key . '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', true));
        $visitor->out = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
            . "Sec-WebSocket-Accept: $accept\r\n\r\n";
        $visitor->open = true;
    }

    /** Take one frame off what has arrived. False if none is complete. */
    private function unpack(Visitor $visitor): bool
    {
        $in = $visitor->in;
        if (strlen($in) < 2) {
            return false;
        }
        [$first, $second] = [ord($in[0]), ord($in[1])];
        [$last, $kind, $length, $start] = [$first & 128, $first & 15, $second & 127, 2];
        if ($length === 126 && strlen($in) >= 4) {
            [$length, $start] = [unpack('n', $in, 2)[1], 4];
        } elseif ($length === 126) {
            return false;
        } elseif ($length === 127) {
            $length = PHP_INT_MAX;
        }
        if (!($second & 128) || $first & 0x70 || $kind > 7 && (!$last || $length > 125)) {
            $visitor->dismiss(1002); // not masked, or not a frame at all
            return false;
        }
        if ($length > MESSAGE) {
            $visitor->dismiss(1009);
            return false;
        }
        $end = $start + 4 + $length;
        if (strlen($in) < $end) {
            return false;
        }
        $data = substr($in, $start + 4, $length) ^ str_repeat(substr($in, $start, 4), intdiv($length, 4) + 1);
        $visitor->in = substr($in, $end);

        if (--$visitor->credit < 0) {
            $visitor->dismiss(1008);
        } elseif ($kind === 8) {
            $visitor->dismiss(1000);
        } elseif ($kind === 9) {
            $visitor->out .= frame($data, 10);
        } elseif ($kind < 2) {
            $visitor->message .= $data;
            if (strlen($visitor->message) > MESSAGE) {
                $visitor->dismiss(1009);
            } elseif ($last) {
                [$message, $visitor->message] = [$visitor->message, ''];
                $this->hear($visitor, $message);
            }
        } elseif ($kind !== 10) {
            $visitor->dismiss(1003);
        }
        return true;
    }

    /** What a page says: {"year": 1913}, {"ride": [...]} or, on foot again, {"ride": null}. Ignore the rest. */
    private function hear(Visitor $visitor, string $message): void
    {
        $said = json_decode($message, true, 4);
        if (!is_array($said)) {
            return;
        }
        if (is_int($said['year'] ?? null)) {
            $this->visit($visitor, $said['year']);
        }
        if (isRide($said['ride'] ?? null)) {
            $this->ride($visitor, $said['ride']);
        } elseif (array_key_exists('ride', $said) && $said['ride'] === null) {
            $this->dismount($visitor);
        }
    }

    /** Go to a year. A page that stays there says so again and again, and the answer shows that the line still works. */
    private function visit(Visitor $visitor, int $year): void
    {
        if ($visitor->year !== $year) {
            $this->dismount($visitor);
            $visitor->year = $year;
        }
        $visitor->say(['year' => $year]);
    }

    private function ride(Visitor $visitor, array $ride): void
    {
        if ($visitor->year === null || !$visitor->ride && count($this->riders($visitor->year)) >= RIDES) {
            return;
        }
        $visitor->ride = [$visitor->ride[0] ?? random_int(1, 2 ** 48), ...$ride];
        $visitor->reported = now();
        $this->news[$visitor->year]['moved'][$visitor->id] = $visitor;
    }

    private function dismount(Visitor $visitor): void
    {
        if ($visitor->ride) {
            $this->news[$visitor->year]['gone'][$visitor->ride[0]] = $visitor->id;
            unset($this->news[$visitor->year]['moved'][$visitor->id]);
            $visitor->ride = null;
        }
    }

    /** @return array<int, Visitor> */
    private function riders(int $year): array
    {
        return array_filter($this->visitors, fn($visitor) => $visitor->ride && $visitor->year === $year);
    }

    /** Tell each year what has changed there. Nobody hears about their own ride. */
    private function tell(): void
    {
        foreach ($this->news as $year => $news) {
            $moved = array_map(fn($visitor) => $visitor->ride, $news['moved'] ?? []);
            foreach ($this->visitors as $id => $visitor) {
                $rides = array_values(array_diff_key($moved, [$id => true]));
                $gone = array_keys(array_diff($news['gone'] ?? [], [$id]));
                if ($visitor->year === $year && ($rides || $gone)) {
                    $visitor->say(['year' => $year, 'rides' => $rides, 'gone' => $gone]);
                }
            }
        }
        $this->news = [];
    }
}

$address = $argv[1] ?? 'localhost:9000';
$options = stream_context_create(['socket' => ['backlog' => 128, 'tcp_nodelay' => true]]);
$door = @stream_socket_server("tcp://$address", $code, $error, STREAM_SERVER_BIND | STREAM_SERVER_LISTEN, $options);
if (!$door) {
    fwrite(STDERR, "Can't listen on $address: $error\n");
    exit(1);
}
stream_set_blocking($door, false);
echo 'Listening on ' . stream_socket_get_name($door, false) . "\n";
(new Server($door))->run();
