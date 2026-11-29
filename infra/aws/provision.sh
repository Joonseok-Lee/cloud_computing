#!/usr/bin/env bash
# AWS 에 배포용 네트워크와 EC2 한 대를 만든다 (과제 조건: Own VPC, 8 분반 80.80.0.0/16, EC2 배포).
# 몇 번 돌려도 결과가 같다 — 태그 Name 으로 찾아서 있으면 그대로 쓰고 없으면 만든다.
#
#   VPC 80.80.0.0/16 ─ 퍼블릭 서브넷 80.80.1.0/24 ─ 인터넷 게이트웨이
#                       └ EC2 (Ubuntu 24.04, t3.micro, gp3 20GB) + 탄력적 IP
#   보안 그룹: 22(SSH, CD 가 GitHub 러너에서 접속), 80·443(HTTPS 인증서·서비스)
#
# 키 페어의 개인 키(PEM)는 화면에 찍지 않고 바로 ~/.ssh/diary-key.pem 파일로만 저장한다 (권한 400).
#
# 실행: aws login (또는 aws configure) 뒤  infra/aws/provision.sh
# 바꿀 수 있는 값: AWS_REGION, INSTANCE_TYPE, KEY_FILE
set -euo pipefail

REGION="${AWS_REGION:-ap-northeast-2}"
PROJECT="diary"
VPC_CIDR="80.80.0.0/16"
SUBNET_CIDR="80.80.1.0/24"
AZ="${REGION}a"
INSTANCE_TYPE="${INSTANCE_TYPE:-t3.micro}"
KEY_NAME="${PROJECT}-key"
KEY_FILE="${KEY_FILE:-$HOME/.ssh/${KEY_NAME}.pem}"
AMI_PARAM="/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"

export AWS_REGION="$REGION" AWS_PAGER=""
log() { printf '[aws] %s\n' "$*"; }
die() { printf '[aws] 실패: %s\n' "$*" >&2; exit 1; }
tags() { echo "ResourceType=$1,Tags=[{Key=Name,Value=$2},{Key=Project,Value=$PROJECT}]"; }
none() { [ -z "$1" ] || [ "$1" = "None" ]; }

aws sts get-caller-identity --query Account --output text >/dev/null 2>&1 ||
  die "AWS 자격 증명이 없어요. 먼저 'aws login' 으로 로그인하세요"
log "계정 $(aws sts get-caller-identity --query Account --output text), 리전 $REGION"

# 1) VPC
VPC_ID=$(aws ec2 describe-vpcs --filters "Name=tag:Name,Values=${PROJECT}-vpc" "Name=cidr,Values=$VPC_CIDR" \
  --query 'Vpcs[0].VpcId' --output text)
if none "$VPC_ID"; then
  VPC_ID=$(aws ec2 create-vpc --cidr-block "$VPC_CIDR" \
    --tag-specifications "$(tags vpc ${PROJECT}-vpc)" --query Vpc.VpcId --output text)
  aws ec2 wait vpc-available --vpc-ids "$VPC_ID"
  log "VPC 생성 $VPC_ID ($VPC_CIDR)"
else
  log "VPC 있음 $VPC_ID ($VPC_CIDR)"
fi
aws ec2 modify-vpc-attribute --vpc-id "$VPC_ID" --enable-dns-support '{"Value":true}'
aws ec2 modify-vpc-attribute --vpc-id "$VPC_ID" --enable-dns-hostnames '{"Value":true}'

# 2) 퍼블릭 서브넷
SUBNET_ID=$(aws ec2 describe-subnets --filters "Name=vpc-id,Values=$VPC_ID" "Name=cidr-block,Values=$SUBNET_CIDR" \
  --query 'Subnets[0].SubnetId' --output text)
if none "$SUBNET_ID"; then
  SUBNET_ID=$(aws ec2 create-subnet --vpc-id "$VPC_ID" --cidr-block "$SUBNET_CIDR" --availability-zone "$AZ" \
    --tag-specifications "$(tags subnet ${PROJECT}-public-a)" --query Subnet.SubnetId --output text)
  log "서브넷 생성 $SUBNET_ID ($SUBNET_CIDR, $AZ)"
else
  log "서브넷 있음 $SUBNET_ID ($SUBNET_CIDR)"
fi
aws ec2 modify-subnet-attribute --subnet-id "$SUBNET_ID" --map-public-ip-on-launch

# 3) 인터넷 게이트웨이
IGW_ID=$(aws ec2 describe-internet-gateways --filters "Name=attachment.vpc-id,Values=$VPC_ID" \
  --query 'InternetGateways[0].InternetGatewayId' --output text)
if none "$IGW_ID"; then
  IGW_ID=$(aws ec2 create-internet-gateway --tag-specifications "$(tags internet-gateway ${PROJECT}-igw)" \
    --query InternetGateway.InternetGatewayId --output text)
  aws ec2 attach-internet-gateway --internet-gateway-id "$IGW_ID" --vpc-id "$VPC_ID"
  log "인터넷 게이트웨이 생성·연결 $IGW_ID"
else
  log "인터넷 게이트웨이 있음 $IGW_ID"
fi

# 4) 라우팅 테이블 (0.0.0.0/0 → IGW) 과 서브넷 연결
RT_ID=$(aws ec2 describe-route-tables --filters "Name=vpc-id,Values=$VPC_ID" "Name=tag:Name,Values=${PROJECT}-public-rt" \
  --query 'RouteTables[0].RouteTableId' --output text)
if none "$RT_ID"; then
  RT_ID=$(aws ec2 create-route-table --vpc-id "$VPC_ID" --tag-specifications "$(tags route-table ${PROJECT}-public-rt)" \
    --query RouteTable.RouteTableId --output text)
  log "라우팅 테이블 생성 $RT_ID"
fi
aws ec2 create-route --route-table-id "$RT_ID" --destination-cidr-block 0.0.0.0/0 --gateway-id "$IGW_ID" >/dev/null 2>&1 ||
  aws ec2 replace-route --route-table-id "$RT_ID" --destination-cidr-block 0.0.0.0/0 --gateway-id "$IGW_ID"
ASSOC=$(aws ec2 describe-route-tables --route-table-ids "$RT_ID" \
  --query "RouteTables[0].Associations[?SubnetId=='$SUBNET_ID'].RouteTableAssociationId | [0]" --output text)
if none "$ASSOC"; then
  aws ec2 associate-route-table --route-table-id "$RT_ID" --subnet-id "$SUBNET_ID" >/dev/null
  log "서브넷을 라우팅 테이블에 연결"
fi

# 5) 보안 그룹
SG_ID=$(aws ec2 describe-security-groups --filters "Name=vpc-id,Values=$VPC_ID" "Name=group-name,Values=${PROJECT}-web" \
  --query 'SecurityGroups[0].GroupId' --output text)
if none "$SG_ID"; then
  SG_ID=$(aws ec2 create-security-group --vpc-id "$VPC_ID" --group-name "${PROJECT}-web" \
    --description "diary: SSH for CD, HTTP/HTTPS" \
    --tag-specifications "$(tags security-group ${PROJECT}-web)" --query GroupId --output text)
  log "보안 그룹 생성 $SG_ID"
fi
allow() { # 프로토콜 포트 설명
  aws ec2 authorize-security-group-ingress --group-id "$SG_ID" --ip-permissions \
    "IpProtocol=$1,FromPort=$2,ToPort=$2,IpRanges=[{CidrIp=0.0.0.0/0,Description=$3}]" >/dev/null 2>&1 || true
}
allow tcp 22 ssh-cd
allow tcp 80 http-acme
allow tcp 443 https
allow udp 443 http3
log "보안 그룹 규칙: 22/tcp, 80/tcp, 443/tcp, 443/udp"

# 6) 키 페어 — 개인 키는 파일로만, 화면에 찍지 않는다
if aws ec2 describe-key-pairs --key-names "$KEY_NAME" >/dev/null 2>&1; then
  [ -f "$KEY_FILE" ] || die "AWS 에 키 페어 $KEY_NAME 가 이미 있는데 $KEY_FILE 이 없어요. 개인 키는 다시 받을 수 없으니, 그 파일을 찾거나 AWS 에서 키 페어를 지운 뒤 다시 돌리세요"
  log "키 페어 있음 $KEY_NAME ($KEY_FILE)"
else
  [ ! -e "$KEY_FILE" ] || die "$KEY_FILE 이 이미 있어요. 덮어쓰지 않아요 — 옮기거나 KEY_FILE 을 바꿔 주세요"
  mkdir -p "$(dirname "$KEY_FILE")"
  (umask 077 && aws ec2 create-key-pair --key-name "$KEY_NAME" --key-type ed25519 \
    --tag-specifications "$(tags key-pair "$KEY_NAME")" --query KeyMaterial --output text > "$KEY_FILE")
  chmod 400 "$KEY_FILE"
  log "키 페어 생성 $KEY_NAME → $KEY_FILE (권한 400, 내용은 출력하지 않음)"
fi

# 7) EC2
INSTANCE_ID=$(aws ec2 describe-instances --filters "Name=tag:Name,Values=${PROJECT}-server" "Name=vpc-id,Values=$VPC_ID" \
  "Name=instance-state-name,Values=pending,running,stopping,stopped" --query 'Reservations[0].Instances[0].InstanceId' --output text)
if none "$INSTANCE_ID"; then
  AMI_ID=$(aws ssm get-parameter --name "$AMI_PARAM" --query Parameter.Value --output text)
  INSTANCE_ID=$(aws ec2 run-instances --image-id "$AMI_ID" --instance-type "$INSTANCE_TYPE" \
    --key-name "$KEY_NAME" --subnet-id "$SUBNET_ID" --security-group-ids "$SG_ID" \
    --block-device-mappings 'DeviceName=/dev/sda1,Ebs={VolumeSize=20,VolumeType=gp3,DeleteOnTermination=true}' \
    --metadata-options HttpTokens=required \
    --tag-specifications "$(tags instance ${PROJECT}-server)" "$(tags volume ${PROJECT}-server-root)" \
    --query 'Instances[0].InstanceId' --output text)
  log "EC2 생성 $INSTANCE_ID ($INSTANCE_TYPE, Ubuntu 24.04 $AMI_ID)"
else
  log "EC2 있음 $INSTANCE_ID"
  aws ec2 start-instances --instance-ids "$INSTANCE_ID" >/dev/null 2>&1 || true
fi
aws ec2 wait instance-running --instance-ids "$INSTANCE_ID"

# 8) 탄력적 IP (재시작해도 주소가 그대로 — 도메인·sslip.io·GitHub 시크릿이 안 바뀐다)
ALLOC_ID=$(aws ec2 describe-addresses --filters "Name=tag:Name,Values=${PROJECT}-eip" \
  --query 'Addresses[0].AllocationId' --output text)
if none "$ALLOC_ID"; then
  ALLOC_ID=$(aws ec2 allocate-address --domain vpc --tag-specifications "$(tags elastic-ip ${PROJECT}-eip)" \
    --query AllocationId --output text)
  log "탄력적 IP 할당 $ALLOC_ID"
fi
aws ec2 associate-address --allocation-id "$ALLOC_ID" --instance-id "$INSTANCE_ID" --allow-reassociation >/dev/null
PUBLIC_IP=$(aws ec2 describe-addresses --allocation-ids "$ALLOC_ID" --query 'Addresses[0].PublicIp' --output text)

cat <<OUT

[aws] 끝
  VPC        $VPC_ID  $VPC_CIDR
  서브넷     $SUBNET_ID  $SUBNET_CIDR ($AZ)
  보안 그룹  $SG_ID
  EC2        $INSTANCE_ID  $INSTANCE_TYPE
  공인 IP    $PUBLIC_IP
  주소       https://${PUBLIC_IP//./-}.sslip.io/admin/  (첫 배포 뒤)
  개인 키    $KEY_FILE

GitHub 저장소 Settings → Secrets and variables → Actions 에 넣을 값
  VM_HOST         $PUBLIC_IP
  VM_USER         ubuntu
  VM_SSH_KEY      $KEY_FILE 파일 내용 전체
  VM_KNOWN_HOSTS  부팅 1~2분 뒤:  ssh-keyscan -p 22 $PUBLIC_IP
OUT
