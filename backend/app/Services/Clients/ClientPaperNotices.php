<?php

namespace App\Services\Clients;

use App\Models\Client;
use App\Models\Notice;
use App\Models\User;
use App\Services\Permissions\Access;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Tells the people responsible for clients when an active client's contract
 * or power of attorney is missing or has expired (Part II 6). A client may be
 * registered without either; this only makes sure somebody knows.
 *
 * Responsible: everybody who manages every client's record (edit rights over
 * all records), and whoever registered the client if they still may see
 * clients. Clients keep no responsible lawyer of their own yet.
 *
 * Run daily (clients:check-papers). A notice is sent once per person, client
 * and paper state: an expired paper is told again only if it is renewed and
 * then runs out on a new date.
 */
final class ClientPaperNotices
{
    /** @return int how many notices were sent */
    public function run(): int
    {
        $users = User::query()->with('employee')->get();
        $managers = $users->filter(fn (User $user) => Access::allows($user, 'clients.edit') && Access::seesEveryone($user));
        $sent = 0;

        Client::query()->where('status', 'Active')->with('contracts')->get()->each(function (Client $client) use ($users, $managers, &$sent) {
            $owner = $users->firstWhere('id', $client->created_by);
            $people = $managers->when(
                $owner && Access::allows($owner, 'clients.view'),
                fn (Collection $list) => $list->concat([$owner])->unique('id'),
            );
            foreach ($this->problems($client) as [$kind, $title, $body]) {
                $title = Str::limit($title, 157);
                foreach ($people as $user) {
                    $href = '/clients/'.$client->id;
                    $known = Notice::query()->where(['user_id' => $user->id, 'kind' => $kind, 'href' => $href, 'title' => $title])->exists();
                    if (! $known) {
                        Notice::send([$user], $kind, $title, $body, $href);
                        $sent++;
                    }
                }
            }
        });

        return $sent;
    }

    /** @return list<array{string, string, string}> kind, title, body */
    private function problems(Client $client): array
    {
        $name = $client->displayName();
        $long = fn (?string $date) => $date ? date('d M Y', strtotime($date)) : '';
        $problems = [];

        $contract = $client->contractState();
        if ($contract['state'] === 'Missing') {
            $problems[] = ['client-contract-missing', 'No contract on file for '.$name, 'Client '.$client->client_no.' has no contract with the firm.'];
        } elseif ($contract['state'] === 'Expired') {
            $problems[] = ['client-contract-expired', 'The contract of '.$name.' has expired'.($contract['expiry'] ? ' ('.$long($contract['expiry']).')' : ''), 'Client '.$client->client_no.' has no contract in force.'];
        }

        $poa = $client->poaState();
        if ($poa['state'] === 'Missing') {
            $problems[] = ['client-poa-missing', 'No power of attorney on file for '.$name, 'Client '.$client->client_no.' has no power of attorney with the firm.'];
        } elseif ($poa['state'] === 'Expired') {
            $problems[] = ['client-poa-expired', 'The power of attorney of '.$name.' has expired ('.$long($poa['expiry']).')', 'Client '.$client->client_no.'\'s power of attorney '.$client->poa_no.' is no longer valid.'];
        }

        return $problems;
    }
}
