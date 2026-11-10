/* Milestone 0: proves the qcc toolchain and the target run our binaries. */
#include <stdio.h>
#include <sys/utsname.h>

int main(void)
{
    struct utsname u;
    if (uname(&u) == -1) {
        perror("uname");
        return 1;
    }
    printf("hello from %s %s %s\n", u.sysname, u.release, u.machine);
    return 0;
}
