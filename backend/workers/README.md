# Workers

Background jobs (Redis + Arq) for long-running work: experiment matrices, attacker-agent searches, purple-loop rounds. The API queues jobs; workers run them and write results through the harness.
